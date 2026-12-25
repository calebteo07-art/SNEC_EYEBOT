"use client";
/* A day in the clinic (/cases/day), "The day sheet" (docs/design-locks.md, `solo`). A
 * practice clinic: the patients I have unlocked, booked one after another, one question each
 * about the order of that patient's procedure, against the clinic's clock.
 *
 * The engine is the law (day.ts plans the day, keeps the clock and scores it) and every
 * sentence that is not a step's own comes from words.ts. This file holds where the student
 * is (the sheet, a question, its verdict, the summary), runs the question's real-time
 * allowance, and draws. It prints one step from before the one asked, the engine's `after`,
 * and never reads the checklist for another. It never shows whether a step is critical, or
 * its category, before the answer.
 *
 * Nothing leaves the device (criterion 11): one read of the pool when the screen opens, and
 * no request from then on. No Lumens, no streak, no League. The device keeps the timer
 * choice and the steps missed (kept.ts: a procedure, a step and a day each, no count and no
 * score). A step missed on another day is asked again where its procedure can be booked;
 * that a question was one is said after its answer. A student with nothing kept leaves no
 * mark on the device. Under the sheet's rows a key forgets the student's kept steps, asked once more in
 * place. The day is named by its seed: the date, a mark of the student and how many
 * days have been played since the screen opened, so today's first day is the same day after
 * a reload and "Another day" is another. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertGlyph, CheckGlyph, CrossGlyph } from "@/components/craft/glyphs.tsx";
import { EmptyState, ErrorState } from "@/components/craft/States.tsx";
import { GameKey } from "@/components/game/GameKey.tsx";
import { motionOk } from "@/components/game/motion.ts";
import { apiErrorMessage } from "@/aurora/lib/apiError";
import { cue } from "@/lib/feedback.ts";
import { useAuth } from "@/screens/AuthContext";
import {
  PATIENTS, answer, askable, clock, facing, open, pickPatients, planDay, seedOf, summary,
  type Day, type Patient, type State, type Step,
} from "./day.ts";
import { KEPT_KEY, asksBack, dayOf, forget, holds, keep, mostBack, owed, put, readKept, since, whoOf, type Miss } from "./kept.ts";
import * as W from "./words.ts";

/** A patient of the pool: the engine's, and the age the screen prints. */
interface Booked extends Patient { age: number }
/** Where the timer choice is kept. The device holds that and the steps missed (`KEPT_KEY`). */
export const TIMER_KEY = "eyebot_clinic_timer";

type View = "sheet" | "question" | "verdict" | "summary";

/* The device's memory. `get` is undefined where it cannot be read at all, which is not
   the same as holding nothing. */
const store = {
  get: (k: string): string | null | undefined => { try { return localStorage.getItem(k); } catch { return undefined; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* read back below */ } },
  remove: (k: string) => { try { localStorage.removeItem(k); } catch { /* read back below */ } },
};

/* The real seconds a question has been on screen, counted only while the tab is shown.
   `left` is what remains of the allowance (null on a day with no timer), read four times a
   second; `spent` is asked at the press. */
function useAllowance(key: string, allowance: number | null, running: boolean) {
  const spentMs = useRef(0);
  const since = useRef<number | null>(null);
  const [left, setLeft] = useState<number | null>(allowance);
  const spent = useCallback(() => (spentMs.current + (since.current === null ? 0 : performance.now() - since.current)) / 1000, []);
  useEffect(() => {
    spentMs.current = 0;
    since.current = running && document.visibilityState === "visible" ? performance.now() : null;
    setLeft(allowance);
    if (!running) return undefined;
    const seen = () => {
      if (document.visibilityState === "visible") {
        if (since.current === null) since.current = performance.now();
      } else if (since.current !== null) {
        spentMs.current += performance.now() - since.current;
        since.current = null;
      }
    };
    document.addEventListener("visibilitychange", seen);
    const tick = allowance === null ? 0 : window.setInterval(() => setLeft(Math.max(0, allowance - spent())), 250);
    return () => { document.removeEventListener("visibilitychange", seen); window.clearInterval(tick); };
  }, [key, allowance, running, spent]);
  return { left, spent };
}

/* A mark and a word for what an answer was: never colour alone. */
function Mark({ what }: { what: string }) {
  if (what.startsWith("Right")) return <CheckGlyph className="cd-mark cd-mark--right" />;
  if (what.startsWith(W.NOT_SURE)) return <i className="cd-mark cd-mark--unsure" aria-hidden="true" />;
  if (what.startsWith("Not yet due") || what.startsWith("Done already")) return <CrossGlyph className="cd-mark cd-mark--wrong" />;
  return null;
}

/* A step the question showed, with what it was: in the verdict's list, and in a miss's
   stretch of the checklist on the summary. */
function ShownRow({ row, right }: { row: { step: Step; tag: string; chosen: boolean; critical: boolean }; right: boolean }) {
  return (
    <li className="cd-step" data-tag={row.tag} data-chosen={row.chosen || undefined}>
      <span className="cd-n">{row.step.number}</span>
      <span className="cd-step__text">{row.step.action}</span>
      <span className="cd-step__tags">
        <span className={`cd-tag cd-tag--${row.tag === "Done" || row.tag === W.NAMED ? "done" : row.tag === "Not yet due" ? "later" : "first"}`}>{row.tag === "Done" || row.tag === W.NAMED ? <CheckGlyph className="cd-mark" /> : <i className="cd-dot" aria-hidden="true" />}{row.tag}</span>
        {row.critical ? <span className="cd-tag cd-tag--critical"><AlertGlyph className="cd-mark" />{W.CRITICAL_TAG}</span> : null}
        {row.chosen ? <span className="cd-tag cd-tag--chose">{right ? <CheckGlyph className="cd-mark cd-mark--right" /> : <CrossGlyph className="cd-mark cd-mark--wrong" />}{W.YOURS}</span> : null}
      </span>
    </li>
  );
}
/* A row of the checklist the question did not show: its number and its sentence, whole. */
const plain = (step: Step) => (
  <li key={step.number} className="cd-step cd-step--plain" data-testid="day-between">
    <span className="cd-n">{step.number}</span>
    <span className="cd-step__text">{step.action}</span>
  </li>
);

/* A long run of such rows, folded behind its numbers. A button and not <details>: Chromium
   fetched the italic face when a page with a closed <details> was left, and the day makes no
   request (criterion 11). The rows are in the page only while it is open. */
function Fold({ steps }: { steps: Step[] }) {
  const [shown, setShown] = useState(false);
  return (
    <li className="cd-run">
      <button type="button" className="cd-run__key" aria-expanded={shown} onClick={() => setShown((o) => !o)} data-testid="day-run">{W.runLabel(steps)}</button>
      {shown ? <ol className="cd-list">{steps.map(plain)}</ol> : null}
    </li>
  );
}

/* The day as an appointment page: a row a patient. */
function Sheet({ state, chair }: { state: State; chair: number | null }) {
  return (
    <ol className="cd-sheet" data-testid="day-sheet" aria-label={W.SHEET_KEY}>
      {state.day.visits.map((visit, i) => {
        const words = W.rowState(state, i, chair);
        const critical = W.rowCritical(state, i);
        return (
          <li key={visit.patient.id} className="cd-row" data-testid="day-row" aria-current={i === chair ? "true" : undefined}>
            <span className="cd-row__time">{W.timeOf(visit.booked)}</span>
            <span className="cd-row__who">
              <b>{visit.patient.name}</b>
              <span>{visit.patient.procedure} · {visit.patient.minutes} min</span>
            </span>
            <span className="cd-row__state" data-testid="day-row-state"><Mark what={words} />{words}</span>
            {critical ? <span className="cd-row__critical" data-testid="day-row-critical"><AlertGlyph className="cd-mark" />{W.CRITICAL}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}

export function DayScreen() {
  const { user } = useAuth();
  const [pool, setPool] = useState<Booked[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [timed, setTimed] = useState(true);
  const [round, setRound] = useState(0); // days played since the screen opened
  const [state, setState] = useState<State | null>(null); // null until the clinic is opened
  const [view, setView] = useState<View>("sheet");
  const [called, setCalled] = useState(0); // the clinic second the patient in the chair was called
  const [peek, setPeek] = useState(false); // the sheet, opened from the strip on a phone
  /* For each answer: the day of the press, and whether the device, read back after it,
     holds the step (an answer not right) or no longer does (a right one). */
  const [wrote, setWrote] = useState<{ day: string; ok: boolean }[]>([]);
  /* A mark of the student, for the seed and for the misses kept: the same every time, and not their id. */
  const who = user ? whoOf(user.studentId) : "";
  const head = useRef<HTMLHeadingElement>(null);
  /* The key that forgets what is kept: at rest, asked once more, and what came of it. `again`
     is whether the day forgotten from asked a kept step, and so was planned again. */
  const [forgetting, setForgot] = useState<{ at: "rest" | "asked" | "done" | "failed"; again: boolean; who: string }>({ at: "rest", again: false, who });
  /* What came of it is said to the student it was done for, and to nobody after them. */
  const forgot = forgetting.who === who ? forgetting : { at: "rest" as const, again: false, who };
  const [reads, setReads] = useState(0); // the device is read again after a forgetting
  const keptFocus = useRef<HTMLElement>(null);

  useEffect(() => {
    try { if (localStorage.getItem(TIMER_KEY) === "off") setTimed(false); } catch { /* no storage */ }
  }, []);
  useEffect(() => {
    let live = true;
    fetch("/api/cases/day", { credentials: "include" })
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((data: { patients?: Booked[] }) => { if (live) setPool(data.patients ?? []); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);

  /* The day's name. A seed in the address pins it (the harness's, and a way to play one day
     again); else the date, the student and the round. */
  const seed = useMemo(() => {
    const pinned = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("seed");
    const base = pinned !== null && /^\d{1,10}$/.test(pinned) ? Number(pinned) >>> 0 : seedOf(`${dayOf(Date.now())}:${who}`);
    return (base + round) >>> 0;
  }, [who, round]);

  /* How many patients: as many as I have procedures with questions, eight at most, so no
     two are on one procedure (criterion 7). */
  const patients = useMemo(() => (pool ? Math.min(PATIENTS, new Set(pool.filter((p) => askable(p.procedure, p.steps).length > 0).map((p) => p.procedure)).size) : 0), [pool]);
  /* The device is read once for a day (a new seed is a new read, the timer choice is not),
     and again after a forgetting: `onDevice` is every step it holds for me, and `back` the ones
     missed on another day that this pool can be asked, half the day at most. Their
     procedures are booked. */
  const onDevice = useMemo<Miss[]>(() => (pool && who ? readKept(store.get(KEPT_KEY) ?? null, who) : []), [pool, who, seed, reads]);
  const back = useMemo<Miss[]>(() => {
    if (!pool || patients === 0) return [];
    return asksBack(owed(onDevice, dayOf(Date.now())), pool, mostBack(patients));
  }, [pool, patients, onDevice]);
  const day = useMemo<Day | null>(() => {
    if (!pool || patients === 0) return null;
    return planDay(pickPatients(pool, seed, patients, undefined, back.map((b) => b.procedure)), seed, timed, undefined, back);
  }, [pool, patients, seed, timed, back]);
  const ages = useMemo(() => new Map((pool ?? []).map((p) => [p.id, p.age])), [pool]);

  const at = state ? (view === "verdict" ? state.answers.length - 1 : state.answers.length) : 0;
  const asking = view === "question" && state !== null;
  const f = asking ? facing(state) : null;
  const { left, spent } = useAllowance(`${seed}:${at}`, f?.decision.allowance ?? null, asking);

  /* Focus follows the view: the question's heading, the verdict's, the summary's. */
  const stage = `${view}:${at}:${seed}`;
  const first = useRef(true);
  const changed = useRef(0);
  useEffect(() => { changed.current = performance.now(); }, [stage]);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!peek) head.current?.focus();
  }, [stage, peek]);
  /* A view's keys and options sit where the last view's did, so the second tap of a double
     tap would land on the next one: a pointer's press counts only once a view has been up
     a quarter of a second. A key press is not held back (`detail` is 0 for one): the focus
     has moved to a heading by then. (A key held down on a button does repeat. On the key
     that forgets it goes between asking and keeping, with focus on "Keep them", and never
     forgets.) */
  const SETTLE_MS = 250;
  const steady = (e?: { detail: number }) => !e || e.detail === 0 || performance.now() - changed.current >= SETTLE_MS;

  const chooseTimer = (next: boolean) => {
    setTimed(next);
    try { if (next) localStorage.removeItem(TIMER_KEY); else localStorage.setItem(TIMER_KEY, "off"); } catch { /* no storage */ }
  };
  const openClinic = (e: { detail: number }) => {
    if (!day || !steady(e)) return;
    setState(open(day));
    setForgot({ at: "rest", again: false, who }); // opening the clinic while asked keeps them
    setWrote([]);
    setCalled(0);
    setView("question");
  };
  const choose = useCallback((chosen: number | null) => {
    /* Not while the sheet is over the question (a phone): the options are not on screen. */
    if (view !== "question" || !state || (peek && head.current?.offsetParent === null)) return;
    const asked = facing(state);
    const next = answer(state, chosen, spent());
    if (next === state || !asked) return;
    const { right } = next.answers[next.answers.length - 1];
    cue(right ? "correct" : "miss");
    /* The device is read again for every answer and only this answer is applied to it:
       another tab's day may have written since this one was planned. The day is the day
       of the press, not of the plan: a sheet left open overnight would else date a miss
       the day before it was made. Nothing is written where the answer changes nothing
       kept. Then the device is read back, and `ok` is what it holds: the step after an
       answer that was not right, and no longer the step after a right one. */
    const today = dayOf(Date.now());
    let ok = false;
    const raw = who ? store.get(KEPT_KEY) : undefined;
    if (raw !== undefined) {
      const step = { procedure: asked.patient.procedure, step: asked.decision.step };
      const held = readKept(raw, who);
      const kept = keep(held, step, right, today);
      if (JSON.stringify(kept) !== JSON.stringify(held)) {
        const next = put(raw, who, kept); // null: nothing is kept, and the record goes, the mark with it
        if (next === null) store.remove(KEPT_KEY); else store.set(KEPT_KEY, next);
      }
      const now = store.get(KEPT_KEY);
      ok = now !== undefined && holds(readKept(now, who), step) !== right;
    }
    setWrote((w) => [...w.slice(0, state.answers.length), { day: today, ok }]);
    setState(next);
    setView("verdict");
  }, [view, state, peek, spent, who]);
  const callNext = (e: { detail: number }) => {
    if (!state || !steady(e)) return;
    setPeek(false);
    if (!facing(state)) { setView("summary"); return; }
    setCalled(clock(state));
    setView("question");
  };
  const another = (e: { detail: number }) => {
    if (!steady(e)) return;
    setState(null);
    setRound((n) => n + 1);
    setView("sheet");
  };

  /* Forgetting. The question's keys come up where the resting key was: "Keep them" is as
     wide as it (day.css), so no point of the resting key is over "Forget them". A pointer's
     press on them waits as a new view's does, and "Forget them" never counts the second
     click of one gesture (`detail` above 1), however slow. Only my record goes
     (kept.ts's `forget`); then the device is read back, and "forgotten" is said only where
     it holds no step of mine. The sheet is planned again from that read. */
  const askForget = (e: { detail: number }) => {
    if (!steady(e)) return;
    changed.current = performance.now();
    setForgot({ at: "asked", again: back.length > 0, who });
  };
  const keepThem = (e: { detail: number }) => { if (steady(e)) setForgot({ at: "rest", again: false, who }); };
  const forgetThem = (e: { detail: number }) => {
    if (!steady(e) || e.detail > 1 || !who) return;
    const raw = store.get(KEPT_KEY);
    if (raw !== undefined) {
      const next = forget(raw, who);
      if (next === null) store.remove(KEPT_KEY); else store.set(KEPT_KEY, next);
    }
    const now = store.get(KEPT_KEY);
    setForgot({ at: now !== undefined && readKept(now, who).length === 0 ? "done" : "failed", again: back.length > 0, who });
    setReads((n) => n + 1);
  };
  /* Focus follows: to "Keep them" when asked, to the sentence that says what came of it,
     and back to the resting key when the steps are kept. */
  const forgotAt = useRef(forgot.at);
  useEffect(() => {
    if (forgotAt.current === forgot.at) return;
    const from = forgotAt.current;
    forgotAt.current = forgot.at;
    if (forgot.at !== "rest" || from === "asked") keptFocus.current?.focus();
  }, [forgot.at]);

  /* Keys 1, 2 and 3 choose; 0 or N is "Not sure". */
  useEffect(() => {
    if (!asking || !f) return undefined;
    const press = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const i = ["1", "2", "3"].indexOf(e.key);
      if (i >= 0) { e.preventDefault(); choose(f.decision.options[i].step); } else if (e.key === "0" || e.key.toLowerCase() === "n") { e.preventDefault(); choose(null); }
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [asking, f, choose]);

  if (failed) {
    return (
      <div className="cd" data-testid="clinic-day">
        <ErrorState title="The clinic didn’t open" action={<GameKey onClick={() => window.location.reload()}>Reload</GameKey>}>
          {apiErrorMessage("Couldn’t load the day’s patients")}
        </ErrorState>
      </div>
    );
  }
  if (!pool) return <div className="cd" data-testid="clinic-day"><p className="cd-note" role="status">Booking the day…</p></div>;
  if (!day) {
    return (
      <div className="cd" data-testid="clinic-day" data-view="nobody">
        <h1 className="gm-sr">{W.TITLE}</h1>
        <EmptyState title={W.NOBODY} action={<GameKey href="/cases">The waiting room</GameKey>}>{W.NOBODY_WHY}</EmptyState>
      </div>
    );
  }

  /* ── The sheet, before the clinic opens ── */
  if (!state || view === "sheet") {
    const before = open(day);
    return (
      <div className="cd cd--page" data-testid="clinic-day" data-view="sheet" data-seed={seed} data-timed={timed}>
        <div className="cd-page">
          <header className="cd-top">
            <h1 className="cd-h1" ref={head} tabIndex={-1}>{W.TITLE}</h1>
            <p className="cd-practice" data-testid="day-practice"><b>{W.PRACTICE}</b> {W.KEPT}</p>
            <p className="cd-rules" data-testid="day-rules">{W.rules(day.visits.length, timed)}</p>
            {who ? <p className="cd-rules" data-testid="day-keeps">{W.KEEPS}{back.length > 0 ? <> <span data-testid="day-back-today">{W.backToday(back.length)}</span></> : null}</p> : null}
          </header>
          <div className="cd-timer" role="radiogroup" aria-label="Timer" data-testid="day-timer">
            {[true, false].map((on) => (
              <button
                key={String(on)} type="button" role="radio" aria-checked={timed === on} tabIndex={timed === on ? 0 : -1}
                className="cd-timer__opt" data-value={on ? "timed" : "untimed"}
                onClick={() => chooseTimer(on)}
                onKeyDown={(e) => {
                  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
                  e.preventDefault();
                  chooseTimer(!on);
                  (e.currentTarget.parentElement?.querySelector(`[data-value="${on ? "untimed" : "timed"}"]`) as HTMLElement | null)?.focus();
                }}
              >
                <i className="cd-timer__dot" aria-hidden="true" />{on ? W.TIMED : W.UNTIMED}
              </button>
            ))}
          </div>
          <Sheet state={before} chair={null} />
          {onDevice.length > 0 || forgot.at === "done" || forgot.at === "failed" ? (
            <section className="cd-kept" aria-labelledby="cd-kept-h" data-testid="day-kept-box" data-at={forgot.at}>
              <h2 className="cd-h3" id="cd-kept-h">{W.KEPT_TITLE}</h2>
              {forgot.at === "done" ? (
                <p className="cd-rules" role="status" tabIndex={-1} ref={keptFocus as React.RefObject<HTMLParagraphElement>} data-testid="day-forgotten">{W.forgotLine(forgot.again)}</p>
              ) : forgot.at === "asked" ? (
                <>
                  <p key="ask" className="cd-rules" id="cd-forget-ask" data-testid="day-forget-ask">{W.forgetAsk(forgot.again)}</p>
                  <div className="cd-kept__keys" role="group" aria-labelledby="cd-forget-ask">
                    <button type="button" className="cd-kept__key cd-kept__key--keep" data-wide={W.FORGET_KEY} ref={keptFocus as React.RefObject<HTMLButtonElement>} onClick={keepThem} data-testid="day-forget-no">{W.KEEP_KEY}</button>
                    <button type="button" className="cd-kept__key" onClick={forgetThem} data-testid="day-forget-yes">{W.FORGET_YES}</button>
                  </div>
                </>
              ) : (
                <>
                  {forgot.at === "failed" ? <p key="failed" className="cd-rules cd-kept__failed" role="alert" data-testid="day-forget-failed">{W.FORGET_FAILED}</p> : <p key="rest" className="cd-rules">{W.KEPT_REST}</p>}
                  <div className="cd-kept__keys">
                    <button type="button" className="cd-kept__key" ref={keptFocus as React.RefObject<HTMLButtonElement>} onClick={askForget} data-testid="day-forget">{W.FORGET_KEY}</button>
                  </div>
                </>
              )}
            </section>
          ) : null}
        </div>
        <div className="cd-foot">
          <GameKey tone="gold" size="lg" pulse onClick={openClinic} data-testid="day-open">{W.OPEN_KEY}</GameKey>
        </div>
      </div>
    );
  }

  /* ── The summary ── */
  if (view === "summary") {
    const s = summary(state);
    /* The question and the answer behind each miss, in the summary's order. A patient is
       asked one question and the day is over, so the two lists run together. */
    const missed = state.day.visits.map((v, i) => ({ decision: v.decisions[0], answer: state.answers[i] })).filter((x) => !x.answer.right);
    return (
      <div className="cd cd--page" data-testid="clinic-day" data-view="summary" data-seed={seed} data-timed={state.day.timed}>
        <div className="cd-page">
          <header className="cd-top">
            <p className="cd-strip cd-strip--still" data-testid="day-strip">{W.practiceLine(state.day.timed)}</p>
            <h1 className="cd-h1" ref={head} tabIndex={-1} data-testid="day-closed">{W.closedLine(s)}</h1>
            <ul className="cd-sum" data-testid="day-sum">
              <li data-testid="day-right">{W.rightLine(s)}</li>
              <li data-testid="day-critical">{s.safe === s.patients.length ? null : <AlertGlyph className="cd-mark" />}{W.criticalLine(s)}</li>
              {s.over > 0 ? <li data-testid="day-lost">{W.lostLine(s, state.day.timed)}</li> : null}
            </ul>
          </header>
          <Sheet state={state} chair={null} />
          <section className="cd-misses" aria-labelledby="cd-misses-h" data-testid="day-misses">
            <h2 className="cd-h2" id="cd-misses-h" data-testid="day-misses-title">{W.missesTitle(s)}</h2>
            {s.misses.length > 0 && state.answers.every((a, i) => a.right || wrote[i]?.ok) ? <p className="cd-listnote" data-testid="day-kept">{W.KEPT_MISSES}</p> : null}
            {s.misses.map((m, i) => {
              const parts = W.stretch(m.patient, missed[i].decision, missed[i].answer);
              return (
                <article key={m.patient.id} className="cd-miss" data-testid="day-miss">
                  <h3 className="cd-miss__h">{m.patient.procedure}</h3>
                  <p className="cd-miss__line"><span className="cd-tag cd-tag--chose"><Mark what={W.missWhy(m.why)} />{W.MISS_CHOSE}: {W.missWhy(m.why)}</span></p>
                  <h4 className="cd-h3" data-testid="day-stretch-title">{W.stretchTitle(parts)}</h4>
                  <p className="cd-listnote" data-testid="day-stretch-note">{W.stretchNote(parts)}</p>
                  <ol className="cd-list" data-testid="day-stretch">
                    {parts.map((p) => (p.kind === "step" ? <ShownRow key={p.step.number} row={p} right={false} />
                      : !p.folded ? p.steps.map(plain) : (
                        <Fold key={p.steps[0].number} steps={p.steps} />
                      )))}
                  </ol>
                </article>
              );
            })}
          </section>
        </div>
        <div className="cd-foot">
          <GameKey tone="gold" size="lg" onClick={another} data-testid="day-again">{W.AGAIN_KEY}</GameKey>
        </div>
      </div>
    );
  }

  /* ── A question or its verdict, under the strip ── */
  const visit = state.day.visits[at];
  const [decision] = visit.decisions;
  const { patient } = visit;
  const s = W.strip(state, at, called);
  /* What is left of the allowance. A question's first frame is drawn before the clock's
     first reading of it: the bar is full then, never missing. */
  const remaining = Math.min(left ?? Infinity, decision.allowance ?? 0);
  const strip = (
    <div className="cd-strip" data-testid="day-strip">
      <p className="cd-strip__words">
        <b data-testid="day-time">{s.time}</b>
        <span data-testid="day-late">{s.late}</span>
        <span data-testid="day-waiting">{s.waiting}</span>
        <span data-testid="day-place">{s.place}</span>
      </p>
      <button type="button" className="cd-strip__sheet" aria-expanded={peek} onClick={() => setPeek((p) => !p)} data-testid="day-peek">
        {peek ? W.BACK_KEY : W.SHEET_KEY}
      </button>
      {asking && decision.allowance !== null ? (
        <span className="cd-bar" data-testid="day-bar" aria-hidden="true">
          <i style={{ transform: `scaleX(${(motionOk() ? remaining : Math.ceil((remaining / decision.allowance) * 10) * decision.allowance / 10) / decision.allowance})` }} />
        </span>
      ) : null}
    </div>
  );
  /* Said once, while it is true enough: from ten seconds left to seven. */
  const ten = asking && left !== null && left <= 10 && left > 7;
  const side = <aside className="cd-side" data-open={peek}><Sheet state={state} chair={at} /></aside>;

  let box;
  if (view === "question") {
    const after = patient.steps.find((x) => x.number === decision.after) ?? null;
    box = (
      <div className="cd-box" data-testid="day-question">
        <p className="cd-who" id="cd-who" data-testid="day-who"><b>{W.patientLine({ ...patient, age: ages.get(patient.id) ?? 0 })}</b> <span>{W.calledLine(visit, called)}</span></p>
        <div className="cd-state" id="cd-state" data-testid="day-state">
          {after ? (
            <>
              <p className="cd-state__done"><span className="cd-tag cd-tag--done"><CheckGlyph className="cd-mark" />{W.DONE}</span> {after.action}</p>
              <p className="cd-state__note">{W.BETWEEN}</p>
            </>
          ) : <p className="cd-state__none">{W.stateLine(patient, decision)}</p>}
        </div>
        <h2 className="cd-ask" ref={head} tabIndex={-1} aria-describedby="cd-who cd-state" data-testid="day-ask">{W.heading(decision)}</h2>
        <div className="cd-opts" role="group" aria-label="Answers">
          {decision.options.map((o, i) => (
            <button key={o.step} type="button" className="cd-opt" data-testid="day-opt" data-step={o.step} onClick={(e) => { if (steady(e)) choose(o.step); }}>
              <kbd className="cd-opt__key" aria-hidden="true">{i + 1}</kbd>
              <span>{patient.steps.find((x) => x.number === o.step)!.action}</span>
            </button>
          ))}
          <button type="button" className="cd-opt cd-opt--unsure" data-testid="day-unsure" onClick={(e) => { if (steady(e)) choose(null); }}>{W.NOT_SURE}</button>
        </div>
        <p className="cd-ten" role="status" data-testid="day-ten">{ten ? W.TEN_LEFT : ""}</p>
      </div>
    );
  } else {
    const a = state.answers[at];
    const v = W.verdict(patient, decision, a);
    const last = facing(state) === null;
    const owes = back.find((b) => b.procedure === patient.procedure && b.step === decision.step);
    box = (
      <>
        <div className="cd-box" data-testid="day-verdict" data-outcome={W.outcome(decision, a)}>
          <p className="cd-who"><b>{W.patientLine({ ...patient, age: ages.get(patient.id) ?? 0 })}</b></p>
          <h2 className="cd-verdict" ref={head} tabIndex={-1} aria-describedby={`${v.critical ? "cd-critical " : ""}cd-reason cd-cost${owes ? " cd-back" : ""}`} data-testid="day-verdict-h"><Mark what={v.heading} />{v.heading}</h2>
          {v.critical ? <p className="cd-critical" id="cd-critical" data-testid="day-verdict-critical"><AlertGlyph className="cd-mark" />{v.critical}</p> : null}
          <p className="cd-reason" id="cd-reason" data-testid="day-reason">{v.reason}</p>
          <p className="cd-cost" id="cd-cost" data-testid="day-cost">{v.cost}</p>
          {owes ? <p className="cd-cost" id="cd-back" data-testid="day-back">{W.backLine(since(owes.day, wrote[at]?.day ?? owes.day), a.right, wrote[at]?.ok === true)}</p> : null}
          <h3 className="cd-h3">{W.LIST_TITLE}</h3>
          <p className="cd-listnote">{W.LIST_NOTE}</p>
          <ol className="cd-list" data-testid="day-list">
            {W.shown(patient, decision, a).map((r) => <ShownRow key={r.step.number} row={r} right={a.right} />)}
          </ol>
        </div>
        <div className="cd-foot">
          <GameKey tone="gold" size="lg" onClick={callNext} data-testid="day-next">{last ? W.CLOSE_KEY : W.NEXT_KEY}</GameKey>
        </div>
      </>
    );
  }

  return (
    <div className="cd cd--live" data-testid="clinic-day" data-view={view} data-seed={seed} data-timed={state.day.timed} data-at={at} data-peek={peek || undefined}>
      <h1 className="gm-sr">{W.TITLE}</h1>
      <div className="cd-main">{box}</div>
      {strip}
      {side}
    </div>
  );
}
