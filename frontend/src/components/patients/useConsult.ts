"use client";
/* The voice consult's engine (docs/design-locks.md, "Patients, the voice consult").
 *
 * It runs the SAME station the typed screen runs, against the same endpoints with the same
 * bodies, so the examiner and the 40/30/30 grader cannot tell a spoken consult from a typed
 * one: /station, /chat (SSE), /observe, /action, /submit, /forfeit. The station's rules are
 * the typed station's own pure modules, imported as they are: the in-order gate, the dual
 * steps, the skip valve, the resume snapshot and the forfeit ledger (shared, so one attempt
 * is one attempt whichever way it is taken).
 *
 * What it adds is the call: half-duplex turns (the recogniser is never open while the
 * patient's voice is), a reply spoken a sentence at a time as it streams, cutting in, and
 * technique said to Iris. Every "exactly once" rule here is a ref set in the same task as
 * the event, never a state flag that a second event in that task would still read as clear.
 *
 * Type mode (locked 2026-12-15) is the same engine with the call taken out: the recogniser
 * never opens, nothing is spoken, and a reply shows as it streams. `?mode=type` says which. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { admit, chipOutcome, dualHalf, panelOnlySteps, type DualKind } from "@/aurora/lib/dualStep";
import { createRoundForfeit } from "@/aurora/lib/forfeitGuard";
import { leaveGuard } from "@/aurora/lib/leaveGuard";
import type { ScoreBreakdown } from "@/aurora/lib/scoreBuckets";
import { advance, currentStep, observeCanTick, performedOnly, skipOutcome } from "@/aurora/lib/stationGate";
import {
  clearSnapshot, clearStation, hasProgress, markForfeited, readSnapshot, wasForfeited, writeSnapshot,
} from "@/aurora/lib/stationResume";
import { timerState } from "@/aurora/lib/stationTimer";
import { canSkip, stationTurn } from "@/aurora/lib/stationTurn";
import { appendChunk, hasMessage, patchMessage } from "@/aurora/lib/streamMessages";
import { refusalReason } from "@/aurora/lib/apiError";
import { submitErrorMessage } from "@/aurora/lib/submitError";
import { grantAchievements } from "@/aurora/rewards/achieve";
import { useReward } from "@/aurora/rewards/RewardProvider";
import { cue } from "@/lib/feedback.ts";
import { sendForfeit } from "@/lib/rewards";
import { getSpeech, type SpeechHandle } from "@/lib/speech.ts";
import { useAuth } from "@/screens/AuthContext";
import {
  dualLine, emotionOf, faultLine, gradeLine, heardSoFar, isEcho, isServiceNotice, lookOf, modeOf, pickVoice, silentSpeechMs,
  speakable, takeSentences, ECHO_WINDOW_MS, EXAM_PREFIX, GRADE_PREFIX, LISTEN_LANGS, MAX_SILENT_WINDOWS, MIN_TECHNIQUE, MODE_KEY,
  type ActionGrade, type Card, type Emotion, type ExamAction, type ListenFault, type Mode, type Phase, type StationPhase, type Target,
} from "./consult.ts";

export interface CaseInfo {
  case_id: string; title: string; difficulty: string; topic: string; estimated_minutes: number;
  patient: { name: string; age: number; presenting_complaint: string; face?: string };
}
export interface StationData {
  case: CaseInfo;
  checklist: { procedure_name: string; phases: StationPhase[]; total_steps: number; critical_count: number; source: string };
  examination_actions: ExamAction[];
}
export interface ChatMessage { role: "user" | "assistant"; content: string; channel: "patient" | "eyebot"; id?: string }
export interface DomainResult {
  history_score: number; investigations_score: number; diagnosis_score: number; management_score: number;
  history_feedback: string; investigations_feedback: string; diagnosis_feedback: string; management_feedback: string;
  total_score: number; critical_hit: number; critical_total: number;
  score_100: number; verdict: string;
  checklist_coverage: number; checklist_coverage_max: number;
  consult_technique: number; consult_technique_max: number;
  judgement_safety: number; judgement_safety_max: number;
  safe: boolean | null; missed_critical: string[];
  breakdown?: ScoreBreakdown;
}
export interface Coaching { highlights: string[]; did_wrong: string[]; missed: string[]; focus: string }

/* The typed station's own bound: the server truncates past it rather than rejecting. */
const MAX_TRANSCRIPT = 400;
const toApi = (msgs: ChatMessage[]) => msgs.map(({ role, content }) => ({ role, content }));

/* The reply in flight: what has streamed, what has been said, and whether the student cut in. */
interface Reply { id: string; sentences: string[]; started: number; buffer: string; done: boolean; cut: boolean; full: string }

export function useConsult(caseId: string) {
  const router = useRouter();
  const qc = useQueryClient();
  const { user } = useAuth();
  // A ref, so the exit further down reads it without being set up again, which would fire it.
  const student = useRef<string | undefined>(undefined);
  student.current = user?.studentId;
  const { enqueue } = useReward();
  const speech = useMemo(() => getSpeech(), []);

  // ── The station (the typed station's state, kept in the same shape). ──
  const [station, setStation] = useState<StationData | null>(null);
  const [loadError, setLoadError] = useState<"missing" | "locked" | "api" | null>(null);
  const store = typeof window === "undefined" ? null : window.sessionStorage;
  const mine = useRef(user?.studentId ?? "").current; // whose consult this is, for as long as it is on screen
  const resumed = useRef(readSnapshot(caseId, mine, store)).current;
  const wasResumed = useRef(hasProgress(resumed)).current;

  const [messages, setMessagesState] = useState<ChatMessage[]>(() => (resumed?.messages ?? []) as ChatMessage[]);
  const [ticked, setTickedState] = useState<Set<number>>(() => new Set(resumed?.ticked ?? []));
  const [autoSteps, setAutoSteps] = useState<Set<number>>(() => new Set(resumed?.autoSteps ?? []));
  const [chartDone, setChartDone] = useState<Set<number>>(() => new Set(resumed?.chartDone ?? []));
  const [askedDual, setAskedDual] = useState<Set<number>>(() => new Set(resumed?.askedDual ?? []));
  const [skipped, setSkipped] = useState<Set<number>>(() => new Set(resumed?.skipped ?? []));
  const [attempts, setAttempts] = useState(0);
  const [skipping, setSkipping] = useState(false);
  const [grades, setGrades] = useState<Record<number, string>>({});

  const messagesRef = useRef(messages);
  const tickedRef = useRef(ticked);
  const chartDoneRef = useRef(chartDone);
  const askedDualRef = useRef(askedDual);
  const orderRef = useRef<number[]>([]);
  const observableRef = useRef<number[]>([]);
  const dualRef = useRef<Set<number>>(new Set());
  const panelOnlyRef = useRef<Set<number>>(new Set());
  /* State and its ref move together: the next line of the same task must see the new value. */
  const setMessages = useCallback((next: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => {
    messagesRef.current = typeof next === "function" ? next(messagesRef.current) : next;
    setMessagesState(messagesRef.current);
  }, []);
  const setTicked = useCallback((next: Set<number>) => { tickedRef.current = next; setTickedState(next); }, []);

  // ── Talk or type. The address says which; a switch rewrites it. ──
  const [mode, setModeState] = useState<Mode>(() => (typeof window === "undefined" ? "talk" : modeOf(window.location.search)));
  const modeRef = useRef<Mode>(mode);

  // ── The call. ──
  const [phase, setPhaseState] = useState<Phase>("before");
  const [target, setTargetState] = useState<Target>("patient");
  const [procedure, setProcedureState] = useState<ExamAction | null>(null);
  const [micOn, setMicOnState] = useState(false);
  const [listening, setListening] = useState(false);
  const [hearing, setHearing] = useState(false);
  const [interim, setInterim] = useState("");
  const [fault, setFaultState] = useState<ListenFault | null>(speech.canListen ? null : "unsupported");
  const [typing, setTyping] = useState(!speech.canListen);
  const [spoken, setSpoken] = useState("");
  const [emotion, setEmotion] = useState<Emotion>("calm");
  const [card, setCard] = useState<Card | null>(null);
  const [cheer, setCheer] = useState(0);
  const [marking, setMarking] = useState(false); // Iris is grading a technique

  const phaseRef = useRef<Phase>("before");
  const targetRef = useRef<Target>("patient");
  const procedureRef = useRef<ExamAction | null>(null);
  const micOnRef = useRef(false);
  const faultRef = useRef<ListenFault | null>(speech.canListen ? null : "unsupported");
  const holdRef = useRef(false); // the leave confirm is open: nothing listens behind a dialog
  const setPhase = useCallback((p: Phase) => { phaseRef.current = p; setPhaseState(p); }, []);
  const setTarget = useCallback((t: Target) => { targetRef.current = t; setTargetState(t); }, []);
  const setProcedure = useCallback((a: ExamAction | null) => { procedureRef.current = a; setProcedureState(a); }, []);
  const setMicOn = useCallback((on: boolean) => { micOnRef.current = on; setMicOnState(on); }, []);
  const setFault = useCallback((f: ListenFault | null) => { faultRef.current = f; setFaultState(f); }, []);

  const turnLatch = useRef(false);          // a turn is being answered: nothing else may post
  const win = useRef<{ id: number; target: Target; handle: SpeechHandle } | null>(null);
  const winSeq = useRef(0);
  const taken = useRef(0);                  // the last listening window that delivered words
  const silent = useRef(0);
  const reply = useRef<Reply | null>(null);
  const voice = useRef<SpeechHandle | null>(null);
  const voiceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSaid = useRef("");
  const saidAt = useRef(0);                    // when the patient last stopped speaking
  const chatAbort = useRef<AbortController | null>(null);
  const observeAbort = useRef<AbortController | null>(null);
  const observeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);

  // ── The handover and the grade. ──
  const [findings, setFindings] = useState(resumed?.findings ?? "");
  const [recommendation, setRecommendation] = useState(resumed?.recommendation ?? "");
  const [dictating, setDictating] = useState<"findings" | "recommendation" | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<DomainResult | null>(null);
  const [coaching, setCoaching] = useState<Coaching | null>(null);
  const [lumens, setLumens] = useState(0);
  const [lumensSaved, setLumensSaved] = useState(true);
  const [deck, setDeck] = useState<{ key: string; label: string } | null>(null);
  const submitLatch = useRef(false);
  const dictation = useRef<SpeechHandle | null>(null);

  // ── Leaving. ──
  const guard = useRef(createRoundForfeit()).current;
  const [leaveConfirm, setLeaveConfirm] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  // ── The clock: a resumed consult keeps its start; a fresh one starts at START. ──
  const startedAt = useRef<number>(resumed?.startedAt ?? Date.now());
  const clockRebased = useRef(wasResumed);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const order = (station?.checklist.phases ?? []).flatMap((p) => p.steps).map((s) => s.step_number);
    orderRef.current = order;
    dualRef.current = new Set((station?.examination_actions ?? []).flatMap((a) => a.also_ask_steps ?? []));
    const manual = panelOnlySteps(station?.examination_actions ?? []);
    panelOnlyRef.current = manual;
    observableRef.current = order.filter((n) => !manual.has(n));
  }, [station]);

  useEffect(() => {
    if (!caseId) return;
    let on = true;
    fetch(`/api/cases/${caseId}/station`, { credentials: "include" })
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<StationData>; })
      .then((d) => { if (on) setStation(d); })
      .catch((e: Error) => { if (on) setLoadError(e.message === "404" ? "missing" : e.message === "403" ? "locked" : "api"); });
    return () => { on = false; };
  }, [caseId]);

  useEffect(() => {
    if (!station || result || phase === "before") return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [station, result, phase]);

  // ── Ticks, through the gate (CaseSession's addAuto / applyCharted, unchanged in effect). ──
  const addAuto = useCallback((stepNumbers: number[]) => {
    if (!stepNumbers.length) return;
    const { tick, hold } = admit(stepNumbers, dualRef.current, chartDoneRef.current);
    if (hold.length) {
      const held = new Set([...askedDualRef.current, ...hold]);
      askedDualRef.current = held;
      setAskedDual(held);
    }
    if (!tick.length) return;
    const prev = tickedRef.current;
    const next = advance(orderRef.current, prev, tick);
    if (next.size === prev.size) return;
    setTicked(next);
    setAutoSteps((a) => {
      const b = new Set(a);
      for (const s of next) if (!prev.has(s)) b.add(s);
      return b;
    });
    setCheer((n) => n + 1);
    // Game sounds stay on, and stay out of the patient's way.
    if (phaseRef.current !== "speaking") cue("correct");
  }, [setTicked]);

  const applyCharted = useCallback((steps: number[]) => {
    if (!steps.length) return;
    const charted = new Set([...chartDoneRef.current, ...steps]);
    chartDoneRef.current = charted;
    setChartDone(charted);
  }, []);

  const runObserve = useCallback(async (attempt = 0) => {
    if (!caseId || !alive.current) return;
    if (!observeCanTick(observableRef.current, tickedRef.current)) return;
    observeAbort.current?.abort();
    const ctrl = new AbortController();
    observeAbort.current = ctrl;
    try {
      const res = await fetch(`/api/cases/${caseId}/observe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        signal: ctrl.signal,
        body: JSON.stringify({
          messages: toApi(messagesRef.current.slice(-100)),
          already_ticked: Array.from(tickedRef.current),
          record_done: Array.from(chartDoneRef.current),
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { newly_satisfied?: number[] };
      addAuto(data.newly_satisfied ?? []);
    } catch {
      if (ctrl.signal.aborted || !alive.current) return;
      if (attempt < 1) observeTimer.current = setTimeout(() => void runObserve(attempt + 1), 1200);
    }
  }, [caseId, addAuto]);

  const scheduleObserve = useCallback(() => {
    if (!caseId || !alive.current) return;
    if (observeTimer.current) clearTimeout(observeTimer.current);
    observeTimer.current = setTimeout(() => void runObserve(0), 450);
  }, [caseId, runObserve]);

  const skipStep = useCallback(async () => {
    const step = currentStep(orderRef.current, tickedRef.current);
    if (step === null || skipping) return;
    setSkipping(true);
    try {
      const res = await fetch(`/api/cases/${caseId}/observe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          messages: toApi(messagesRef.current.slice(-100)),
          already_ticked: Array.from(tickedRef.current),
          focus_step: step,
          record_done: Array.from(chartDoneRef.current),
        }),
      });
      const data = res.ok ? ((await res.json()) as { newly_satisfied?: number[] }) : { newly_satisfied: [] };
      const { credit, skip } = skipOutcome(step, data.newly_satisfied);
      if (credit.length) addAuto(credit);
      if (!skip) return;
    } catch {
      /* fall through to the skip: the way out must never fail closed */
    } finally {
      setSkipping(false);
    }
    const next = new Set(tickedRef.current);
    next.add(step);
    setTicked(next);
    setSkipped((prev) => { const x = new Set(prev); x.add(step); return x; });
    if (procedureRef.current) { setProcedure(null); setTarget("patient"); }
  }, [caseId, skipping, addAuto, setTicked, setProcedure, setTarget]);

  // ── Listening: one window, one utterance. ──
  const closeWindow = useCallback(() => {
    const w = win.current;
    if (!w) return;
    win.current = null;
    w.handle.stop();
    setListening(false);
    setHearing(false);
  }, []);

  /* Filled below; the window's callbacks reach the turn handlers through these. */
  const onHeard = useRef<(text: string) => void>(() => {});
  const syncMic = useRef<() => void>(() => {});

  const openWindow = useCallback(() => {
    const id = ++winSeq.current;
    // The slot exists before the recogniser is asked, so one that answers at once (refused,
    // missing) is still this window's answer and not a stray.
    const slot = { id, target: targetRef.current, handle: { stop() {} } as SpeechHandle };
    win.current = slot;
    setInterim("");
    setListening(true);
    const handle = speech.listen({
      langs: LISTEN_LANGS,
      onInterim: (t) => { if (win.current?.id === id) setInterim(t); },
      onHearing: (h) => { if (win.current?.id === id) setHearing(h); },
      onFinal: (text) => {
        // One window, one result: a second final from the same window is not a second turn.
        if (win.current?.id !== id || taken.current === id) return;
        taken.current = id;
        onHeard.current(text);
      },
      onEnd: (why) => {
        if (win.current?.id !== id) return;
        win.current = null;
        setListening(false);
        setHearing(false);
        if (why === "final") { syncMic.current(); return; }
        if (why === "silence") {
          silent.current += 1;
          if (silent.current >= MAX_SILENT_WINDOWS) {
            silent.current = 0;
            micOnRef.current = false;
            setMicOnState(false);
            setCard({ who: "notice", name: "EyeBot", line: "The mic paused itself after a long silence. Tap the mic when you are ready to talk.", note: true });
            return;
          }
          syncMic.current();
          return;
        }
        // Refused, missing, or the browser's speech service did not answer: carry on typed.
        faultRef.current = why;
        setFaultState(why);
        setTyping(true);
        setCard({ who: "notice", name: "EyeBot", line: faultLine(why), note: true });
      },
    });
    if (win.current === slot) slot.handle = handle;
    else handle.stop(); // it ended, or was closed, before it returned
  }, [speech]);

  /* Open or close the recogniser to match where the consult is. Called from effects and,
     so a browser that only listens inside a tap is satisfied, straight from the taps. */
  syncMic.current = () => {
    const handsOnly = lockRef.current && targetRef.current === "patient";
    const want = alive.current && modeRef.current === "talk" && phaseRef.current === "yours" && micOnRef.current && speech.canListen
      && !faultRef.current && !handsOnly && !holdRef.current && !turnLatch.current;
    if (!want) { closeWindow(); return; }
    if (win.current && win.current.target === targetRef.current) return;
    closeWindow();
    openWindow();
  };

  // ── The patient's voice: a sentence at a time. ──
  const stopVoice = useCallback(() => {
    voice.current?.stop();
    voice.current = null;
    if (voiceTimer.current) { clearTimeout(voiceTimer.current); voiceTimer.current = null; }
  }, []);

  const patient = station?.case.patient;
  const patientName = patient?.name ?? "The patient";
  const look = useMemo(() => lookOf(patient?.face, patient?.name ?? ""), [patient?.face, patient?.name]);
  const lookRef = useRef(look);
  lookRef.current = look;
  const nameRef = useRef(patientName);
  nameRef.current = patientName;

  const finishTurn = useCallback(() => {
    const r = reply.current;
    reply.current = null;
    turnLatch.current = false;
    if (r) {
      lastSaid.current = r.sentences.join(" ");
      saidAt.current = Date.now();
      if (isServiceNotice(r.full)) setCard({ who: "notice", name: "EyeBot", line: r.full.trim().slice(1, -1) });
      else if (r.full.trim()) setCard({ who: "patient", name: nameRef.current, line: r.full.trim() });
    }
    if (phaseRef.current === "thinking" || phaseRef.current === "speaking") setPhase("yours");
    setAttempts((n) => n + 1);
    scheduleObserve();
    syncMic.current();
  }, [scheduleObserve, setPhase]);

  const pump = useCallback(() => {
    const r = reply.current;
    if (!r || r.cut || !alive.current || voice.current || voiceTimer.current) return;
    if (modeRef.current === "type") {
      // Nothing is said out loud: the reply is read as it streams in, and the mouth moves
      // while it does. The transcript draws the words straight from the message.
      if (r.started < r.sentences.length) {
        setEmotion(emotionOf(r.sentences[r.sentences.length - 1]));
        r.started = r.sentences.length;
      }
      if (phaseRef.current === "thinking" && (r.sentences.length > 0 || r.buffer.trim() !== "")) setPhase("speaking");
      if (r.done) finishTurn();
      return;
    }
    while (r.started < r.sentences.length) {
      const sentence = r.sentences[r.started];
      r.started += 1;
      const sayable = speakable(sentence);
      if (!sayable) continue; // a stage direction or a service notice: shown, never voiced
      if (phaseRef.current === "thinking") setPhase("speaking");
      setSpoken(r.sentences.slice(0, r.started).map(speakable).filter(Boolean).join(" "));
      setEmotion(emotionOf(sentence));
      let ended = false;
      const next = () => { ended = true; voice.current = null; voiceTimer.current = null; if (reply.current === r) pump(); };
      if (speech.canSpeak) {
        const v = pickVoice(speech.voices(), lookRef.current.gender, lookRef.current.band);
        const handle = speech.speak(sayable, { voice: v, onEnd: next });
        if (!ended) voice.current = handle; // one that ended at once has already moved on
      } else {
        // No voice on this device: the caption is the answer, and the mouth still moves.
        voiceTimer.current = setTimeout(next, silentSpeechMs(sayable));
      }
      return;
    }
    if (r.done) finishTurn();
  }, [speech, finishTurn, setPhase]);

  /* One turn to the patient, spoken or typed. Returns whether it was taken. */
  const say = useCallback(async (text: string, via: "voice" | "typed"): Promise<boolean> => {
    const content = text.trim();
    if (!content || !caseId || turnLatch.current || phaseRef.current !== "yours") return false;
    // A hands-only step is done with its key, never by talking past it.
    const gate = currentStep(orderRef.current, tickedRef.current);
    if (gate !== null && panelOnlyRef.current.has(gate)) return false;
    // The tail of the patient's own sentence, still in the air when the mic reopened.
    if (via === "voice" && Date.now() - saidAt.current < ECHO_WINDOW_MS && isEcho(content, lastSaid.current)) return false;
    turnLatch.current = true;
    silent.current = 0;
    closeWindow();
    setInterim("");
    setCard(null);
    setSpoken("");
    setMessages((prev) => [...prev, { role: "user", content, channel: "patient" }]);
    setPhase("thinking");
    const r: Reply = { id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, sentences: [], started: 0, buffer: "", done: false, cut: false, full: "" };
    reply.current = r;
    chatAbort.current?.abort();
    const ctrl = new AbortController();
    chatAbort.current = ctrl;
    let refused: string | null = null; // taken off the approved list mid-consult
    const take = (flush: boolean) => {
      const { ready, rest } = takeSentences(r.buffer, flush);
      r.buffer = rest;
      if (ready.length) r.sentences.push(...ready);
      if (flush) r.done = true;
      pump();
    };
    try {
      const history = toApi(messagesRef.current.filter((m) => m.channel === "patient").slice(-MAX_TRANSCRIPT));
      const res = await fetch(`/api/cases/${caseId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ messages: history }),
        signal: ctrl.signal,
      });
      if (res.status === 429) throw new Error("rate");
      refused = await refusalReason(res);
      if (!res.ok || !res.body) throw new Error("down");
      setMessages((prev) => [...prev, { role: "assistant", content: "", channel: "patient", id: r.id }]);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let over = false;
      while (!over) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const data = line.slice(6);
          if (data === "[DONE]") { over = true; break; }
          try {
            const parsed = JSON.parse(data) as { text: string };
            if (parsed.text && !r.cut) {
              setMessages((prev) => appendChunk(prev, r.id, parsed.text));
              r.full += parsed.text;
              r.buffer += parsed.text;
              take(false);
            }
          } catch { /* skip a malformed line */ }
        }
      }
      if (!r.cut) take(true);
    } catch (err) {
      if (r.cut || !alive.current) return true; // the student cut in, or left: that path owns the state
      const fb = refused ? `(${refused})`
        : (err as Error)?.message === "rate"
        ? `(You're ${modeRef.current === "type" ? "typing" : "speaking"} faster than the patient can answer. Give it a moment, then carry on.)`
        : "(I'm having trouble reaching the service right now.)";
      setMessages((prev) => hasMessage(prev, r.id)
        ? patchMessage(prev, r.id, () => fb)
        : [...prev, { role: "assistant", content: fb, channel: "patient", id: r.id }]);
      r.full = fb;
      r.sentences = [];
      r.started = 0;
      r.done = true;
      stopVoice();
      finishTurn();
    }
    return true;
  }, [caseId, closeWindow, finishTurn, pump, setMessages, setPhase, stopVoice]);

  /* Stop the patient mid-reply. The transcript keeps what they had started to say. */
  const stopReply = useCallback(() => {
    const r = reply.current;
    if (!r) return;
    r.cut = true;
    stopVoice();
    chatAbort.current?.abort();
    const unsaid = !r.done || r.buffer.trim() !== "";
    const kept = heardSoFar(unsaid ? [...r.sentences, r.buffer || "…"] : r.sentences, r.started);
    setMessages((prev) => hasMessage(prev, r.id)
      ? patchMessage(prev, r.id, () => kept)
      : [...prev, { role: "assistant", content: kept, channel: "patient", id: r.id }]);
    lastSaid.current = r.sentences.slice(0, r.started).join(" ");
    saidAt.current = Date.now();
    setCard({ who: "patient", name: nameRef.current, line: kept });
    reply.current = null;
    turnLatch.current = false;
  }, [setMessages, stopVoice]);

  const cutIn = useCallback(() => {
    if (phaseRef.current !== "speaking" || modeRef.current !== "talk") return;
    stopReply();
    if (speech.canListen && !faultRef.current) setMicOn(true);
    setPhase("yours");
    scheduleObserve();
    syncMic.current();
  }, [scheduleObserve, setMicOn, setPhase, speech, stopReply]);

  // ── Hands: the steps done with a key. ──
  const runAction = useCallback(async (a: ExamAction, technique: string) => {
    setMarking(true);
    try {
      const res = await fetch(`/api/cases/${caseId}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action_label: a.label, technique, finding: a.reveal_text, satisfies_steps: a.satisfies_steps }),
      });
      const refused = await refusalReason(res);
      if (refused && alive.current) {
        setMessages((prev) => [...prev, { role: "assistant", content: refused, channel: "eyebot" }]);
        if (phaseRef.current === "yours" && !turnLatch.current) {
          setCard((c) => (c?.who === "chart" ? { ...c, prev: `EyeBot: ${refused}` } : { who: "notice", name: "EyeBot", line: refused }));
        }
      }
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as ActionGrade;
      if (!alive.current) return;
      if (data?.verdict) {
        setMessages((prev) => [...prev, { role: "assistant", content: `${GRADE_PREFIX}${JSON.stringify(data)}`, channel: "eyebot" }]);
        const said = gradeLine(data.verdict).replace(/[.]$/, "");
        setGrades((g) => ({ ...g, ...Object.fromEntries(a.satisfies_steps.map((n) => [n, said])) }));
        if (phaseRef.current === "yours" && !turnLatch.current) {
          // A reading stays on the plate, because the next step usually needs it: Iris's word
          // on the technique goes above it. With no reading, her word is the card.
          const grade = gradeLine(data.verdict, data.coaching);
          setCard((c) => (c?.who === "chart" ? { ...c, prev: `Iris: ${grade}` } : { who: "iris", name: "Iris", line: grade }));
        }
      } else if (data?.coaching) {
        setMessages((prev) => [...prev, { role: "assistant", content: data.coaching, channel: "eyebot" }]);
      }
    } catch {
      /* graceful: the result is already shown and the step already ticked */
    } finally {
      if (alive.current) setMarking(false);
    }
  }, [caseId, setMessages]);

  /* A technique said (or typed) to Iris. Same floor and same message as the typed panel. */
  const confirmProcedure = useCallback((text: string): boolean => {
    const a = procedureRef.current;
    const steps = text.trim();
    if (!a) return false;
    if (steps.length < MIN_TECHNIQUE) {
      setCard({ who: "iris", name: "Iris", line: `${modeRef.current === "type" ? "Type" : "Say"} a little more: how do you do it, step by step?`, note: true });
      return false;
    }
    turnLatch.current = true;
    setTimeout(() => { turnLatch.current = false; syncMic.current(); }, 0);
    const resultText = a.reveal_text ? ` · Result: ${a.reveal_text}` : "";
    setMessages((prev) => [...prev, { role: "user", content: `${EXAM_PREFIX}${a.label} → ${steps}${resultText}]`, channel: "eyebot" }]);
    const out = chipOutcome(a.satisfies_steps, tickedRef.current, dualRef.current, chartDoneRef.current, askedDualRef.current);
    applyCharted(out.charted);
    addAuto(out.tick);
    setProcedure(null);
    setTarget("patient");
    setInterim("");
    setCard(a.reveal_text
      ? { who: "chart", name: "Result", line: `${a.label}: ${a.reveal_text}` }
      : { who: "iris", name: "Iris", line: `${a.label}: noted.` });
    scheduleObserve();
    void runAction(a, steps);
    return true;
  }, [addAuto, applyCharted, runAction, scheduleObserve, setMessages, setProcedure, setTarget]);

  const performAction = useCallback((a: ExamAction) => {
    if (phaseRef.current !== "yours" || turnLatch.current) return;
    if (a.satisfies_steps.every((n) => tickedRef.current.has(n))) return;
    const out = chipOutcome(a.satisfies_steps, tickedRef.current, dualRef.current, chartDoneRef.current, askedDualRef.current);
    if (out.charted.length && a.quick) {
      const body = a.reveal_text ? ` → record checked · Result: ${a.reveal_text}` : " → record checked";
      setMessages((prev) => [...prev, { role: "user", content: `${EXAM_PREFIX}${a.label}${body}]`, channel: "eyebot" }]);
      applyCharted(out.charted);
      addAuto(out.tick);
      setCard({ who: "chart", name: "Record", line: a.reveal_text ? `${a.label}: ${a.reveal_text}` : `${a.label}: checked.` });
      scheduleObserve();
      syncMic.current();
      return;
    }
    if (a.quick) {
      const body = a.reveal_text ? ` → performed · Result: ${a.reveal_text}` : "";
      setMessages((prev) => [...prev, { role: "user", content: `${EXAM_PREFIX}${a.label}${body}]`, channel: "eyebot" }]);
      addAuto(out.tick);
      setCard(a.reveal_text
        ? { who: "chart", name: "Result", line: `${a.label}: ${a.reveal_text}` }
        : { who: "iris", name: "Iris", line: `${a.label}: done.` });
      scheduleObserve();
      syncMic.current();
      return;
    }
    // An assessed step: the mic turns to Iris, and the student says how they do it.
    setAttempts((n) => n + 1);
    setProcedure(a);
    setTarget("examiner");
    setInterim("");
    setCard({ who: "iris", name: "Iris", line: `${a.label}. Tell me how you do it, step by step.` });
    syncMic.current();
  }, [addAuto, applyCharted, scheduleObserve, setMessages, setProcedure, setTarget]);

  const cancelProcedure = useCallback(() => {
    if (!procedureRef.current) return;
    setProcedure(null);
    setTarget("patient");
    setInterim("");
    setCard(null);
    syncMic.current();
  }, [setProcedure, setTarget]);

  /* What a listening window heard, or what was typed: to Iris if a technique is open, else
     to the patient. */
  /** True when the words were taken as this turn. A typed draft is cleared only then. */
  const send = useCallback((text: string, via: "voice" | "typed"): boolean => {
    if (!text.trim() || turnLatch.current || phaseRef.current !== "yours") return false;
    if (targetRef.current === "examiner") return confirmProcedure(text);
    void say(text, via);
    return turnLatch.current; // say() takes the turn before its first await, or refuses it
  }, [confirmProcedure, say]);
  onHeard.current = (text) => send(text, "voice");

  // ── The keys. ──
  const start = useCallback(() => {
    if (phaseRef.current !== "before" || !station) return;
    const talk = modeRef.current === "talk";
    if (talk) speech.prime(); // inside the tap: phones only let a page speak after one
    if (!clockRebased.current) { clockRebased.current = true; startedAt.current = Date.now(); }
    setNowMs(Date.now());
    setMicOn(talk && speech.canListen && !faultRef.current);
    // Iris names the thing that works: some stations open on a step only a key can do.
    const first = lockRef.current ? "Hands first: press the step when you have done it."
      : `${talk && speech.canListen ? "Say" : "Type"} hello and begin.`;
    setCard({ who: "iris", name: "Iris", line: wasResumed ? "Welcome back. Carry on where you left off." : `Your patient is ready. ${first}`, note: true });
    setPhase(resumed?.handingOver ? "handover" : "yours");
    syncMic.current();
  }, [resumed, setMicOn, setPhase, speech, station, wasResumed]);

  const pressMic = useCallback(() => {
    if (modeRef.current !== "talk") return;
    if (phaseRef.current === "speaking") { cutIn(); return; }
    if (phaseRef.current !== "yours" || !speech.canListen) return;
    if (faultRef.current) {
      // Try the microphone again: the student may have allowed it since.
      setFault(null);
      setCard(null);
      setMicOn(true);
      syncMic.current();
      return;
    }
    silent.current = 0;
    setMicOn(!micOnRef.current);
    syncMic.current();
  }, [cutIn, setFault, setMicOn, speech]);

  const toggleTyping = useCallback(() => {
    if (!speech.canListen || modeRef.current !== "talk") return; // no microphone to go back to
    setTyping((t) => !t);
  }, [speech]);

  /* Talk or type, in place: the transcript, the ticks and the clock are the same attempt.
     Only on the card before or on the student's own turn, never mid-reply or in the handover. */
  const switchMode = useCallback((next: Mode) => {
    const p = phaseRef.current;
    if (next === modeRef.current || (p !== "before" && p !== "yours")) return;
    if (next === "talk") speech.prime(); // inside the tap, so the patient may speak
    modeRef.current = next;
    setModeState(next);
    try { localStorage.setItem(MODE_KEY, next); } catch { /* no storage: the address still says it */ }
    try {
      const url = new URL(window.location.href);
      if (next === "type") url.searchParams.set("mode", "type");
      else url.searchParams.delete("mode");
      window.history.replaceState(null, "", url);
    } catch { /* the room has switched; only a reload would not remember it */ }
    if (next === "talk") {
      setTyping(!speech.canListen || !!faultRef.current);
      if (p === "yours") {
        silent.current = 0;
        setMicOn(speech.canListen && !faultRef.current);
        setCard({ who: "iris", name: "Iris", line: speech.canListen ? "Talking now. Carry on out loud." : "This browser cannot listen, so keep typing. The patient now answers out loud.", note: true });
      }
    } else {
      setMicOn(false);
      setInterim("");
    }
    syncMic.current();
  }, [setMicOn, speech]);

  const end = useCallback(() => {
    if (phaseRef.current === "before" || phaseRef.current === "graded" || phaseRef.current === "handover") return;
    stopReply();
    closeWindow();
    if (procedureRef.current) { setProcedure(null); setTarget("patient"); }
    setPhase("handover");
    scheduleObserve();
  }, [closeWindow, scheduleObserve, setPhase, setProcedure, setTarget, stopReply]);

  const stopDictation = useCallback(() => {
    dictation.current?.stop();
    dictation.current = null;
    setDictating(null);
  }, []);

  const backToPatient = useCallback(() => {
    if (phaseRef.current !== "handover" || submitLatch.current) return;
    stopDictation();
    setPhase("yours");
    syncMic.current();
  }, [setPhase, stopDictation]);

  /* Dictate one handover field: one utterance, appended to what is there. */
  const dictate = useCallback((field: "findings" | "recommendation") => {
    if (phaseRef.current !== "handover" || !speech.canListen || modeRef.current !== "talk") return;
    const same = dictating === field;
    stopDictation();
    if (same) return;
    setDictating(field);
    const add = (t: string) => (prev: string) => (prev.trim() ? `${prev.trim()} ${t}` : t);
    dictation.current = speech.listen({
      langs: LISTEN_LANGS,
      onFinal: (t) => (field === "findings" ? setFindings(add(t)) : setRecommendation(add(t))),
      onEnd: (why) => {
        dictation.current = null;
        setDictating(null);
        if (why === "denied" || why === "error") setFault(why);
      },
    });
  }, [dictating, setFault, speech, stopDictation]);

  const submit = useCallback(async () => {
    if (phaseRef.current !== "handover" || submitLatch.current) return;
    if (!findings.trim() || !recommendation.trim()) return;
    submitLatch.current = true;
    stopDictation();
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch(`/api/cases/${caseId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          student_id: user?.studentId,
          messages: toApi(messagesRef.current.slice(-MAX_TRANSCRIPT)),
          findings: findings.trim(),
          recommendation: recommendation.trim(),
          performed_steps: performedOnly(tickedRef.current, skipped),
          skipped_steps: Array.from(skipped),
        }),
      });
      if (!res.ok) { setSubmitError(submitErrorMessage(res.status, await refusalReason(res))); submitLatch.current = false; return; }
      const data = (await res.json().catch(() => null)) as { result?: DomainResult; coaching?: Coaching; lumens_awarded?: number; lumens_saved?: boolean; deck?: { key: string; label: string } | null; status?: number } | null;
      // A slow grade has already answered 200 to keep the line open, so a failure is in the
      // reply itself. One that was cut off is a failure too, and submitting again is safe.
      if (!data?.result) { setSubmitError(submitErrorMessage(data?.status ?? 500)); submitLatch.current = false; return; }
      // Graded: from here nothing can post again, so the latch is never released.
      setResult(data.result);
      setCoaching(data.coaching ?? null);
      setLumens(data.lumens_awarded ?? 0);
      setLumensSaved(data.lumens_saved ?? true);
      setDeck(data.deck ?? null);
      setPhase("graded");
      clearStation(caseId, store);
      // Home greets a finished consult once (HomeLobby reads and clears this).
      try { sessionStorage.setItem("eyebot_session_complete", "1"); } catch { /* no storage */ }
      qc.invalidateQueries({ queryKey: ["progress"] });
      try {
        const sc = data.result.score_100 ?? 0;
        const ids = ["first_station",
          ...(sc >= 60 ? ["station_pass"] : []),
          ...(sc >= 100 && data.result.missed_critical.length === 0 ? ["flawless_station"] : [])];
        grantAchievements(user?.studentId ?? "", ids, data.lumens_awarded ?? 0).forEach(enqueue);
      } catch { /* graded and shown: an achievement hiccup is not the student's problem */ }
    } catch {
      setSubmitError(submitErrorMessage(null));
      submitLatch.current = false;
    } finally {
      setSubmitting(false);
    }
  }, [caseId, enqueue, findings, qc, recommendation, setPhase, skipped, stopDictation, store, user?.studentId]);

  // ── Leaving forfeits once (CaseSession's rule and ledger, unchanged). ──
  // The card before a fresh consult is where the student learns where their audio goes, and
  // saying no to that must be free: the attempt, and what leaving it costs, start at START.
  // A consult a reload interrupted is already an attempt, so its card still charges.
  const stationActive = !!station && !result && (phase !== "before" || wasResumed);
  useEffect(() => { guard.setActive(stationActive); }, [guard, stationActive]);

  const openLeave = useCallback((href: string) => {
    setPendingHref(href);
    setLeaveConfirm(true);
    holdRef.current = true; // nothing listens behind a dialog
    stopDictation();
    syncMic.current();
  }, [stopDictation]);

  useEffect(() => {
    if (!stationActive) return;
    leaveGuard.arm(openLeave);
    return () => leaveGuard.disarm();
  }, [stationActive, openLeave]);

  useEffect(() => {
    if (!caseId || !stationActive) return;
    writeSnapshot({
      caseId, student: mine,
      messages,
      ticked: [...ticked], skipped: [...skipped], autoSteps: [...autoSteps],
      chartDone: [...chartDone], askedDual: [...askedDual],
      findings, recommendation,
      // The card before is where a second refresh would find me: it must not forget.
      handingOver: phase === "handover" || (phase === "before" && !!resumed?.handingOver),
      startedAt: startedAt.current,
    }, store);
  }, [caseId, mine, store, stationActive, messages, ticked, skipped, autoSteps, chartDone, askedDual, findings, recommendation, phase, resumed]);

  useEffect(() => {
    if (!stationActive) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [stationActive]);

  useEffect(() => {
    const beacon = () => {
      if (!guard.spend()) return;
      if (wasForfeited(caseId, store)) return;
      markForfeited(caseId, store);
      sendForfeit(`/api/cases/${caseId}/forfeit`, student.current);
    };
    window.addEventListener("pagehide", beacon);
    return () => { window.removeEventListener("pagehide", beacon); beacon(); };
  }, [guard, caseId, store]);

  /* Whatever ends the screen, nothing keeps listening or talking after it. */
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      const w = win.current;
      win.current = null;
      w?.handle.stop();
      dictation.current?.stop();
      voice.current?.stop();
      if (voiceTimer.current) clearTimeout(voiceTimer.current);
      if (observeTimer.current) clearTimeout(observeTimer.current);
      observeAbort.current?.abort();
      chatAbort.current?.abort();
    };
  }, []);

  const requestLeave = useCallback((href = "/cases") => {
    if (guard.active) { openLeave(href); return; }
    router.push(href);
  }, [guard, openLeave, router]);

  const cancelLeave = useCallback(() => {
    setLeaveConfirm(false);
    setPendingHref(null);
    holdRef.current = false;
    syncMic.current();
  }, []);

  const confirmLeave = useCallback(() => {
    if (guard.spend()) {
      const already = wasForfeited(caseId, store);
      markForfeited(caseId, store);
      clearSnapshot(caseId, store);
      if (!already) {
        sendForfeit(`/api/cases/${caseId}/forfeit`, student.current);
        qc.invalidateQueries({ queryKey: ["progress"] });
      }
    }
    if (reply.current) reply.current.cut = true;
    chatAbort.current?.abort();
    closeWindow();
    stopDictation();
    stopVoice();
    router.push(pendingHref ?? "/cases");
  }, [caseId, closeWindow, guard, pendingHref, qc, router, stopDictation, stopVoice, store]);

  // ── What the screen needs to know, derived. ──
  const phases = station?.checklist.phases ?? [];
  const order = useMemo(() => phases.flatMap((p) => p.steps).map((s) => s.step_number), [phases]);
  const gateStep = currentStep(order, ticked);
  const manualActions = useMemo(() => (station?.examination_actions ?? []).filter((a) => a.kind === "manual"), [station]);
  const dualSteps = useMemo(() => new Set((station?.examination_actions ?? []).flatMap((a) => a.also_ask_steps ?? [])), [station]);
  const halfOf = (step: number) => dualHalf(step, dualSteps, chartDone, askedDual, ticked);
  const dualGate = gateStep !== null && dualSteps.has(gateStep) ? { half: halfOf(gateStep) } : null;
  const turn = stationTurn(gateStep, panelOnlySteps(manualActions), {
    loaded: !!station, hasResult: !!result, hasEyebot: manualActions.length > 0,
  }, dualGate);
  const handsOnly = turn.lockComposer;
  const lockRef = useRef(handsOnly);
  lockRef.current = handsOnly;

  const dualKind: DualKind = gateStep === null ? "ask"
    : (((station?.examination_actions ?? []).find((a) => (a.also_ask_steps ?? []).includes(gateStep))?.dual_kind as DualKind) || "ask");
  const dualHint = gateStep === null || !dualGate ? "" : dualLine(dualGate.half, dualKind);

  /* The keys beside Iris: only what the gate has unlocked, never the list ahead. A two-part
     step whose key is already pressed has nothing left to press. */
  const handKeys = phase === "yours" && gateStep !== null
    ? manualActions.filter((a) => {
        const earliest = a.satisfies_steps.find((n) => !ticked.has(n));
        return earliest !== undefined && earliest === gateStep && halfOf(earliest) !== "record";
      })
    : [];

  // The gate moved: the student is not stuck any more. Before the paint, or the new step's key
  // spends a frame beside the old step's skip link and the whole desk jumps.
  useLayoutEffect(() => { setAttempts(0); }, [gateStep]);
  // A hands-only step closes the mic, and the step after it opens it again.
  useEffect(() => { syncMic.current(); }, [handsOnly, phase, micOn, fault, target, mode]);

  // Space cuts in while the patient speaks, from anywhere but a field.
  useEffect(() => {
    if (phase !== "speaking" || mode !== "talk") return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== " " || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "BUTTON" || t.tagName === "A")) return;
      e.preventDefault();
      cutIn();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [phase, mode, cutIn]);

  const clock = timerState(startedAt.current, nowMs, station?.case.estimated_minutes ?? 0);

  return {
    station, loadError, wasResumed, look, patientName,
    mode, phase, target, procedure, micOn, listening, hearing, interim, fault, typing, spoken, emotion, card, cheer, marking,
    canListen: speech.canListen, canSpeak: speech.canSpeak,
    messages, ticked, skipped, grades, gateStep, turn, handsOnly, handKeys, dualHint,
    canSkip: canSkip(turn.turn, attempts, !!result), skipping,
    clock,
    findings, recommendation, setFindings, setRecommendation, dictating, submitting, submitError,
    result, coaching, lumens, lumensSaved, deck,
    leaveConfirm,
    start, pressMic, toggleTyping, switchMode, send, end, backToPatient, dictate, submit,
    performAction, cancelProcedure, skipStep,
    requestLeave, cancelLeave, confirmLeave,
  };
}

export type Consult = ReturnType<typeof useConsult>;
