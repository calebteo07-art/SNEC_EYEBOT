"use client";
/* The 3-minute visit: a guest at the open house calls a patient in, does five real steps by
   picking up what is on the desk, and hands over to the next guest. Nothing is saved, so
   there is nothing to clear between guests and no two guests share anything.

   It never stops on the network. Whether a step is right is decided here; only the patient's
   own words can come from the live patient, and a written answer stands in when they don't. */
import { type CSSProperties, type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/screens/AuthContext";
import { ClinicScene } from "../clinic/ClinicScene";
import { Patient } from "../clinic/Patient";
import { lookOf } from "../clinic/acting";
import { CoBrand } from "../components/CoBrand";
import { useReducedMotion } from "../motion";
import { Desk } from "./Desk";
import { MEANWHILE, type Step, TOOLS, type Tool, VISITS, type Visit as VisitOf, clock, hears, nudgeFor, spoken, stepsRight } from "./visits.ts";

interface Line { role: "user" | "assistant"; content: string }
interface Result { visit: VisitOf; seconds: number; slips: number[] }

const LIMIT = 180, HINT_AFTER = 12, ASK_AFTER = 60, LEAVE_AFTER = 75, CARD_FOR = 90;
const RESTING = { pose: "idle", emotion: "calm", mouth: "rest", nod: false } as const;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The time, once a second, and when the guest last touched anything. */
function useClock() {
  const [now, setNow] = useState(() => Date.now());
  const touched = useRef(now);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const touch = () => { touched.current = Date.now(); };
    window.addEventListener("pointerdown", touch, true);
    window.addEventListener("keydown", touch, true);
    return () => {
      clearInterval(tick);
      window.removeEventListener("pointerdown", touch, true);
      window.removeEventListener("keydown", touch, true);
    };
  }, []);
  return { now, touched };
}

/** The live patient's answer, or null when there isn't a usable one in time. */
async function askPatient(caseId: string, lines: Line[], signal: AbortSignal): Promise<string | null> {
  try {
    const res = await fetch(`/api/cases/${caseId}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ messages: lines }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
    });
    if (!res.ok) return null;
    const events = (await res.text()).split("\n").filter((l) => l.startsWith("data: {"));
    return spoken(events.map((l) => (JSON.parse(l.slice(6)) as { text?: string }).text ?? "").join(""));
  } catch {
    return null;
  }
}

function Start({ signedIn, onCall }: { signedIn: boolean; onCall: (v: VisitOf) => void }) {
  return (
    <main className="visit-start">
      <h1>Call your next patient</h1>
      <p>Five steps, about three minutes.</p>
      <div className="visit-files">
        {VISITS.map((v) => (
          <button key={v.caseId} type="button" className="visit-file" onClick={() => onCall(v)}>
            <span className="visit-file__tab">{v.test}</span>
            <span className="visit-file__photo">
              <Patient look={lookOf(v.face, v.patient)} state={RESTING} name={v.name} decorative glasses={v.glasses} />
            </span>
            <span className="visit-file__who"><b>{v.name}, {v.age}</b><small>{v.why}</small></span>
          </button>
        ))}
      </div>
      {/* For whoever is running the booth, not the guest. */}
      <p className="visit-staff">
        {signedIn
          ? <Link href="/homepage">Open the full app</Link>
          : <>Not signed in, so patients use their written answers. <Link href="/">Sign in</Link></>}
      </p>
    </main>
  );
}

function Play({ visit, live, onDone, onLeave }: { visit: VisitOf; live: boolean; onDone: (r: Result) => void; onLeave: () => void }) {
  const { now, touched } = useClock();
  const [began] = useState(now);
  const [stepAt, setStepAt] = useState(now);
  const [ended, setEnded] = useState<number | null>(null);
  const [at, setAt] = useState(0);
  /* How many steps the patient has answered: their glasses move when they say so. */
  const [answered, setAnswered] = useState(0);
  const [just, setJust] = useState<Step | null>(null);
  const [doing, setDoing] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [thinking, setThinking] = useState(false);
  const [talking, setTalking] = useState(false);
  const [draft, setDraft] = useState("");
  const [nudge, setNudge] = useState<string | null>(null);
  const [slips, setSlips] = useState<number[]>([]);
  const [miss, setMiss] = useState<{ tool: Tool; n: number } | null>(null);
  const cue = useRef<HTMLElement>(null);
  const talkBack = useRef(false);
  const turn = useRef<AbortController | null>(null);

  const step = visit.steps[at] as Step | undefined;
  const seconds = ((ended ?? now) - began) / 1000;
  const quiet = (now - Math.max(touched.current, stepAt)) / 1000;
  const [hinted, setHinted] = useState(-1);
  // Worked out here, not in an effect, so the help arrives with the second kind word and not after it.
  const hint = hinted === at || slips.filter((s) => s === at).length >= 2;
  const away = !!step && (now - touched.current) / 1000 >= ASK_AFTER;

  const answer = useCallback((content: string) => setLines((all) => [...all, { role: "assistant", content }]), []);

  // They speak first, once they are seen to be sitting there, unless the guest was quicker.
  useEffect(() => {
    cue.current?.focus();
    const t = setTimeout(() => setLines((all) => all.length ? all : [{ role: "assistant", content: visit.opens }]), 500);
    return () => { clearTimeout(t); turn.current?.abort(); };
  }, [visit]);

  useEffect(() => {
    if (step && quiet >= HINT_AFTER) setHinted(at);
  }, [quiet, at, step]);
  useEffect(() => {
    if (step && (now - touched.current) / 1000 >= LEAVE_AFTER) onLeave();
  }, [now, step, touched, onLeave]);

  // The finished step stays on the card long enough to be read, then the next one is asked.
  useEffect(() => {
    if (!just) return;
    const t = setTimeout(() => setJust(null), just.result ? 3000 : 1500);
    return () => clearTimeout(t);
  }, [just]);
  useEffect(() => {
    if (!doing) return;
    const t = setTimeout(() => setDoing(null), 3600);
    return () => clearTimeout(t);
  }, [doing]);
  useEffect(() => {
    if (ended === null) return;
    const t = setTimeout(() => onDone({ visit, seconds: (ended - began) / 1000, slips }), 3400);
    return () => clearTimeout(t);
  }, [ended, began, slips, visit, onDone]);

  // The box closes by itself once they are understood; the keyboard goes back where it was.
  useEffect(() => {
    if (talking || !talkBack.current) return;
    talkBack.current = false;
    document.querySelector<HTMLElement>('.visit-tool[data-tool="talk"]')?.focus();
  }, [talking]);

  const pass = (done: Step) => {
    const t = Date.now();
    setAt(at + 1);
    setStepAt(t);
    setJust(done);
    setNudge(null);
    setMiss(null);
    if (at + 1 === visit.steps.length) setEnded(t);
  };
  /* Whatever the patient was about to say is overtaken by what the guest does next. */
  const hush = () => {
    turn.current?.abort();
    turn.current = null;
    setThinking(false);
  };

  const pick = (tool: Tool) => {
    if (!step) return;
    if (tool === "talk") { setNudge(null); setTalking(true); talkBack.current = true; return; }
    if (just?.tool === tool) return; // the second half of a double tap
    const no = nudgeFor(visit, at, tool);
    if (no) {
      setNudge(no);
      setSlips([...slips, at]);
      setMiss({ tool, n: (miss?.n ?? 0) + 1 });
      return;
    }
    const does = TOOLS[tool].does;
    hush();
    setDoing(does);
    setLines([...lines, { role: "user", content: `(${does})` }, { role: "assistant", content: step.says }]);
    setAnswered(at + 1);
    pass(step);
  };

  const say = async (text: string) => {
    if (!step || !text.trim()) return;
    hush();
    const mine = new AbortController(), said: Line[] = [...lines, { role: "user", content: text.trim() }];
    const right = step.tool === "talk" && hears(step, text), upTo = at + 1;
    turn.current = mine;
    setLines(said);
    setDraft("");
    setThinking(true);
    if (right) { setTalking(false); pass(step); } else if (step.tool === "talk") setNudge("Not quite. You can borrow the line below.");
    const [heard] = await Promise.all([live ? askPatient(visit.caseId, said, mine.signal) : null, wait(900)]);
    if (mine.signal.aborted) return;
    setThinking(false);
    answer(heard ?? (right ? step.says : MEANWHILE));
    if (right) setAnswered(upTo);
  };

  const past = visit.steps.slice(0, answered);
  const glasses = past.findLast((s) => s.glasses !== undefined)?.glasses ?? visit.glasses;
  const last = lines.findLast((l) => l.role === "assistant")?.content ?? "";

  return (
    <>
      <div className="visit-stage">
        <ClinicScene name={visit.patient} face={visit.face} messages={lines} thinking={thinking} streaming={false}
          typing={talking && draft.length > 0} doing={doing} glasses={glasses} up={past.some((s) => s.up)} />
      </div>
      <button type="button" className="visit-pill visit-over" onClick={onLeave}>Start over</button>
      <p className="visit-pill visit-who"><b>{visit.name}, {visit.age}</b> {visit.test}</p>
      <div className="visit-ring" role="timer" aria-label={`${clock(LIMIT - seconds)} left`} style={{ "--left": Math.max(0, 1 - seconds / LIMIT) } as CSSProperties}>
        <b>{clock(LIMIT - seconds)}</b>
      </div>

      <div className="visit-bubble" data-long={last.length > 90 || undefined} data-empty={(!last && !thinking) || undefined} aria-live="polite">
        {thinking ? <span className="visit-dots" role="img" aria-label={`${visit.name} is thinking`}><i /><i /><i /></span> : last}
      </div>

      <section ref={cue} className="visit-cue" tabIndex={-1} aria-live="polite" data-done={!!just || !step || undefined}>
        {just || !step ? (
          <>
            <small><span className="visit-tick" aria-hidden="true" />{just?.done ?? "All five steps done"}</small>
            {just?.result ? <strong>{just.result}</strong> : null}
          </>
        ) : (
          <>
            <small>Step {at + 1} of {visit.steps.length}</small>
            <strong>{step.cue}</strong>
            {nudge ? <em>{nudge}</em> : null}
          </>
        )}
      </section>

      {talking && step ? (
        <form className="visit-say" onSubmit={(e: FormEvent) => { e.preventDefault(); void say(draft); }}
          onKeyDown={(e) => { if (e.key === "Escape") setTalking(false); }}>
          <div className="visit-say__row">
            <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={200} autoFocus autoComplete="off" enterKeyHint="send"
              aria-label={`Say something to ${visit.name}`} placeholder={`Talk to ${visit.name}`} />
            <button type="submit" className="visit-go" disabled={!draft.trim()}>Say it</button>
          </div>
          <div className="visit-say__row">
            {step.line ? (
              <button type="button" className="visit-borrow" data-hot={hint || !!nudge || undefined} onClick={() => void say(step.line!)}>
                <span>Or say:</span> {step.line}
              </button>
            ) : <p>Ask anything you like.</p>}
            <button type="button" className="visit-back" onClick={() => setTalking(false)}>Back to the desk</button>
          </div>
        </form>
      ) : <Desk visit={visit} at={at} hint={hint} miss={miss} onPick={pick} />}

      {away ? (
        <div className="visit-away" role="alertdialog" aria-label="Still there?">
          <strong>Still there?</strong>
          <button type="button" className="visit-go" autoFocus>Carry on</button>
        </div>
      ) : null}
    </>
  );
}

function End({ result: { visit, seconds, slips }, onNext }: { result: Result; onNext: () => void }) {
  const { now, touched } = useClock();
  const next = useRef<HTMLButtonElement>(null);
  const right = stepsRight(slips);
  // Already said, so they sit there pleased instead of saying it again.
  const thanks = useMemo<Line[]>(() => [{ role: "assistant", content: "Thank you." }], []);
  const glasses = visit.steps.findLast((s) => s.glasses !== undefined)?.glasses ?? visit.glasses;
  useEffect(() => { next.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { if ((now - touched.current) / 1000 >= CARD_FOR) onNext(); }, [now, touched, onNext]);
  return (
    <>
      <div className="visit-stage visit-stage--end">
        <ClinicScene name={visit.patient} face={visit.face} messages={thanks} thinking={false} streaming={false} typing={false} doing={null} glasses={glasses} />
      </div>
      <main className="visit-end">
        <article className="visit-file visit-file--done" data-n={VISITS.indexOf(visit)}>
          <span className="visit-file__tab">{visit.test}</span>
          <h1>{visit.name}, {visit.age}</h1>
          <ul>
            {visit.steps.map((s) => (
              <li key={s.step + s.tool}><span className="visit-tick" aria-hidden="true" /><span>{s.done}{s.result ? <small>{s.result}</small> : null}</span></li>
            ))}
          </ul>
          <p>{visit.note}</p>
          <span className="visit-stamp">Seen<b>{clock(seconds)}</b></span>
        </article>
        <div className="visit-end__foot">
          <p><b>{right === 5 ? "All 5 right the first time." : `${right} of 5 right the first time.`}</b> SNEC students practise all {visit.outOf} steps of this one.</p>
          <button ref={next} type="button" className="visit-go" onClick={onNext}>Next guest</button>
        </div>
      </main>
    </>
  );
}

export function Visit() {
  const { user, loading } = useAuth();
  const [visit, setVisit] = useState<VisitOf | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  useReducedMotion(); // sets html[data-motion], which every loop in the clinic obeys
  const reset = useCallback(() => { setVisit(null); setResult(null); }, []);
  const stage = result ? "end" : visit ? "play" : "start";
  return (
    <div className="visit" data-stage={stage} data-testid="visit">
      <div className="visit-room" />
      <CoBrand className="visit-pill visit-brand" />
      {result ? <End result={result} onNext={reset} />
        : visit ? <Play visit={visit} live={!!user} onDone={setResult} onLeave={reset} />
        : <Start signedIn={!!user || loading} onCall={setVisit} />}
    </div>
  );
}
