"use client";
/* The daily check-in: "Tap in at the Iris Line" (docs/design-locks.md, Phase 5, 2026-12-15).
 * Answering today's one question is tapping through a fare gate: each answer is a lane, the
 * right lane opens, and the streak line moves on a stop. The mechanics are the old screen's,
 * unchanged: GET status (done today → straight Home), GET question, POST answer; the day is
 * marked on this device only by an answer or a skip, never by loading. Outside the game
 * shell (it is the gate into it), on the shell's material. */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/screens/AuthContext";
import { useProgress } from "@/hooks/useProgress";
import { syncStreakFromBackend } from "@/lib/legacy/gamification";
import { apiErrorMessage } from "@/aurora/lib/apiError";
import { firstNameOf } from "@/aurora/lib/displayName";
import { Logo } from "@/aurora/Logo";
import { cue } from "@/lib/feedback";
import { useOffline } from "@/components/lost/SignalLost.tsx";
import { isSoundOn, setSoundOn, subscribeSound } from "@/lib/sound";
import { useIdlePause } from "@/components/craft/useIdlePause";
import { DoorSlip } from "@/components/lost/DoorCard";
import { NOTES } from "@/components/lost/lostModel";
import { Arrow, Cross, SoundGlyph, StationScene, TapGlyph, Tick } from "./art";
import { IrisLine } from "./IrisLine";
import { buildLine, sgtToday, skipCost, type LineDetail } from "./line";

interface Question { question: string; topic: string; options: string[]; question_id: string }
interface Result { correct: boolean; answer: string; feedback: string }
type Phase = "status" | "loading" | "failed" | "question" | "sending" | "answered";

const POSES = { ask: "/brand/iris.png", right: "/brand/poses/groove.webp", wrong: "/brand/poses/wave.webp" };
const letter = (i: number) => String.fromCharCode(65 + i);
const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
  document.documentElement.dataset.motion === "reduce";
function hello(): string {
  const h = new Date().getHours();
  return h < 12 ? "Morning" : h < 18 ? "Afternoon" : "Evening";
}

export function CheckInGate() {
  const router = useRouter();
  const qc = useQueryClient();
  const { user, setCheckInDone } = useAuth();
  const root = useRef<HTMLDivElement | null>(null);
  const goKey = useRef<HTMLButtonElement | null>(null);
  const latch = useRef(false); // one answer per day: two taps in one frame send one request
  const rewarded = useRef(false);
  useIdlePause(root);

  const [phase, setPhase] = useState<Phase>("status");
  const [statusStreak, setStatusStreak] = useState<number | null>(null);
  const [q, setQ] = useState<Question | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [leaving, setLeaving] = useState(false);
  const offline = useOffline();
  const sound = useSyncExternalStore(subscribeSound, isSoundOn, () => true);

  const today = useMemo(() => sgtToday(Date.now()), []);
  const progress = useProgress();
  // Only a read made on this visit, about today: a persisted payload from yesterday would
  // draw yesterday's line.
  const raw = progress.isFetchedAfterMount ? progress.data?.streak_detail : undefined;
  const detail: LineDetail | null = raw && raw.week.some((c) => c.date === today) ? raw : null;
  const answered = phase === "answered";
  const line = useMemo(
    () => buildLine({ today, detail, tapped: answered, fallbackStreak: statusStreak }),
    [today, detail, answered, statusStreak],
  );
  const cost = useMemo(() => skipCost(today, detail), [today, detail]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const statusRes = await fetch("/api/checkin/status", { credentials: "include" });
        if (!statusRes.ok) throw new Error("status_failed");
        const status = await statusRes.json();
        if (cancelled) return;
        // Once a day: already checked in (here or on another device) → straight in, no lanes.
        if (status.checkin_done_today) {
          setCheckInDone(true);
          router.replace("/homepage");
          return;
        }
        setStatusStreak(status.streak ?? 0);
        syncStreakFromBackend(status.streak ?? 0);
        setPhase("loading");
        const qRes = await fetch("/api/checkin/question", { credentials: "include" });
        if (!qRes.ok) throw new Error("question_failed");
        const data = await qRes.json();
        if (cancelled) return;
        setQ(data);
        setPhase("question");
      } catch {
        if (!cancelled) setPhase("failed");
      }
    })();
    for (const src of [POSES.right, POSES.wrong]) new Image().src = src; // the answer swaps poses instantly
    return () => { cancelled = true; };
    // Once per mount; a retry is a page reload, which remounts.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (answered) goKey.current?.focus({ preventScroll: true });
  }, [answered]);

  // A tier reached today: the interchange lights with the reward sound, once.
  useEffect(() => {
    if (line.reached && !rewarded.current) {
      rewarded.current = true;
      cue("reward");
    }
  }, [line.reached]);

  async function pick(i: number) {
    if (latch.current || phase !== "question" || !q) return;
    latch.current = true;
    cue("tap");
    setPicked(i);
    setPhase("sending");
    try {
      const res = await fetch("/api/checkin/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ student_id: user?.studentId, question_id: q.question_id, answer: q.options[i] }),
      });
      // A JSON-bodied 401/400/429 parses fine: without this it would mark the day done
      // while the server never counted it.
      if (!res.ok) throw new Error("answer_failed");
      const data = await res.json();
      setResult({ correct: Boolean(data.correct), answer: data.correct_answer ?? "", feedback: data.feedback ?? "" });
      setCheckInDone(true);
      qc.invalidateQueries({ queryKey: ["progress"] });
      setPhase("answered");
      if (data.correct) cue("correct");
    } catch {
      // Offline, a reload would lose the page as well.
      toast.error(offline ? "No signal, so that tap didn’t count. Try again when it’s back." : apiErrorMessage("Couldn’t submit your answer"));
      setPicked(null);
      setPhase("question");
      latch.current = false;
    }
  }

  function skip() {
    setCheckInDone(true);
    qc.invalidateQueries({ queryKey: ["progress"] });
    router.push("/homepage");
  }

  function allAboard() {
    if (leaving) return;
    qc.invalidateQueries({ queryKey: ["progress"] });
    if (reducedMotion()) { router.push("/homepage"); return; }
    setLeaving(true);
    window.setTimeout(() => router.push("/homepage"), 420);
  }

  function toggleSound() {
    setSoundOn(!sound);
    if (!sound) cue("tap");
  }

  const right = result && q ? q.options.indexOf(result.answer) : -1;
  const laneState = (i: number) => {
    if (!answered) return phase === "failed" || offline ? "is-dim" : "";
    if (i === right) return i === picked ? "is-open is-chosen" : "is-open";
    if (i === picked) return "is-shut is-chosen";
    return "is-dim";
  };
  const verdict = answered && result ? (result.correct ? "right" : "wrong") : null;
  // With the question or the signal down she waves: the pose she asks in has its thumb up.
  const pose = verdict === "right" ? POSES.right : verdict === "wrong" || phase === "failed" || (offline && !answered) ? POSES.wrong : POSES.ask;
  const say = verdict === "right" ? "Beep beep! You're through!"
    : verdict === "wrong" ? (right >= 0 ? `So close! Gate ${letter(right)} was the way.` : "So close! It still counts.")
    : `${hello()}, ${firstNameOf(user?.fullName)}! ${phase === "failed" ? "The lights are out. Try a reload." : "Which gate today?"}`;
  // With no signal an answer cannot be counted, so the gates dim and Iris says to wait. A tap is
  // still tried: a browser can call itself offline and be wrong, and that must lock nobody out.
  const waiting = offline && phase === "question";
  const showLanes = phase === "loading" || phase === "question" || phase === "sending" || answered;
  const stampCode = line.todayCode != null ? ` · IR ${line.todayCode}` : "";

  return (
    <div className="ci" ref={root} data-phase={phase} data-dark={phase === "failed" || (offline && !answered) || undefined} data-verdict={verdict ?? undefined}>
      <StationScene />
      <header className="ci-top">
        <span className="ci-logo"><span aria-hidden="true"><Logo size={26} /></span>EyeBot</span>
        <span className="ci-top__sp" />
        <button type="button" className="ci-sound" aria-pressed={sound} onClick={toggleSound}>
          <span className="gm-sr">Game sounds</span>
          <SoundGlyph on={sound} />
        </button>
      </header>

      <IrisLine line={line} />

      <main className="ci-gate">
        <div className="ci-gantry">
          <span className="ci-gantry__rod ci-gantry__rod--l" aria-hidden="true" />
          <span className="ci-gantry__rod ci-gantry__rod--r" aria-hidden="true" />
          <h1 className="ci-gantry__sign">{answered ? "Tapped in today" : "Tap in for today"}</h1>
          <section className="ci-board" aria-live="polite">
            {phase === "failed" ? (
              <DoorSlip note={NOTES.checkinFailed} data-testid="checkin-failed" />
            ) : answered && result && q ? (
              <>
                <p className={`ci-board__head ci-board__head--${verdict}`}>
                  <span className="ci-led">{result.correct ? "Gate open" : picked === null ? "Not this gate" : `Not gate ${letter(picked)}`}</span>
                  <span className="ci-board__topic">{q.topic}</span>
                </p>
                <p className="ci-board__q ci-board__q--small">{q.question}</p>
                <p className="ci-board__verdict">
                  {result.correct ? "You got it: " : right >= 0 ? `The answer is ${letter(right)}: ` : "The answer is: "}
                  <b>{result.answer}</b>
                </p>
                {result.feedback && <p className="ci-board__why">{result.feedback}</p>}
                <p className="ci-board__stamp">
                  <span className="ci-stamp">{result.correct ? "Tapped in" : "Still counts"}{stampCode}</span>
                </p>
              </>
            ) : q ? (
              <>
                <p className="ci-board__head">
                  <span className="ci-led">Today’s question</span>
                  <span className="ci-board__topic">{q.topic}</span>
                </p>
                <p className="ci-board__q">{q.question}</p>
                <p className="ci-board__hint">{waiting ? "You’re offline. Wait for the signal, then tap in, so it counts." : "Pick the right gate to tap in. Any answer counts as today’s stop."}</p>
              </>
            ) : (
              <>
                <p className="ci-board__head"><span className="ci-led">Today’s question</span></p>
                <p className="ci-board__q ci-board__q--small">Today’s question is on its way.</p>
              </>
            )}
          </section>
        </div>

        {showLanes && (
          <div className="ci-lanes" role="group" aria-label="Answers" data-locked={phase !== "question"}>
            {(q?.options ?? ["", "", "", ""]).map((opt, i) => {
              const face = (
                <span className="ci-lane__screen">
                  <span className="ci-lane__key" aria-hidden={!q}>{letter(i)}</span>
                  <span className="ci-lane__text" data-ct-answer="">{opt}</span>
                  <span className="ci-lane__tap">
                    {answered && i === right ? <Tick /> : answered && i === picked ? <Cross /> : <TapGlyph />}
                  </span>
                </span>
              );
              if (!q) return <div key={i} className="ci-lane is-loading" aria-hidden="true">{face}</div>;
              if (answered) return <div key={i} className={`ci-lane ${laneState(i)}`}>{face}</div>;
              return (
                <button key={i} type="button" className={waiting ? "ci-lane is-off" : "ci-lane"} onClick={() => pick(i)}
                  aria-busy={phase === "sending" && picked === i ? true : undefined}
                  aria-disabled={phase === "sending" ? true : undefined}>
                  {face}
                </button>
              );
            })}
          </div>
        )}
        {(showLanes || phase === "failed") && (
          <div className="ci-gate__row" aria-hidden="true">
            <span className="ci-gate__post" />
            {[0, 1, 2, 3].map((i) => (
              <GateLane key={i} state={laneState(i)} open={answered && i === right} />
            ))}
          </div>
        )}
        <figure className="ci-iris">
          <figcaption className="ci-iris__say">{waiting ? "Wait for signal, so it counts!" : say}</figcaption>
          <img src={pose} alt="" width={220} height={220} />
        </figure>
        <footer className="ci-foot">
          {answered ? (
            <button ref={goKey} type="button" className="gm-key gm-key--gold gm-key--lg ci-go" onClick={allAboard}
              aria-busy={leaving || undefined}>
              <span className="gm-key__face"><span className="gm-key__label">All aboard</span></span>
            </button>
          ) : phase !== "status" && (
            <>
              <button type="button" className="ci-skip" onClick={skip} disabled={phase === "sending"}>Skip today</button>
              {cost && phase !== "failed" && <span className="ci-skip__cost">{cost}</span>}
            </>
          )}
        </footer>
      </main>

      {leaving && (
        <div className="ci-doors" aria-hidden="true">
          <span className="ci-door ci-door--l" />
          <span className="ci-door ci-door--r" />
        </div>
      )}
    </div>
  );
}

function GateLane({ state, open }: { state: string; open: boolean }) {
  return (
    <>
      <span className={`ci-gate__lane ${state}`}>
        <span className="ci-flap ci-flap--l" />
        <span className="ci-flap ci-flap--r" />
        <span className="ci-gate__floor" />
        {open && <span className="ci-gate__arrow"><Arrow /></span>}
      </span>
      <span className="ci-gate__post" />
    </>
  );
}
