"use client";
/* The vision simulator (/vision), "Through their eyes" (docs/design-locks.md, `solo`). One
 * clinic corridor, seen as a patient with a condition sees it, with the sentence from my own
 * notes beside every effect.
 *
 * Every decision is in plan.ts (what is drawn and said, from the ledger), every pixel in
 * scene.ts (the healthy picture) and effects.ts (what a condition does to it). This file
 * holds the four choices (condition, view, switches, healthy eye), paints the canvas when
 * one changes, and writes the words.
 *
 * Two effects move (floaters, flashes). While one of them is drawn the picture is painted
 * again every frame over its kept still half; switching both off, or the healthy eye on,
 * stops it. With reduced motion (the system's or the app's own switch) there is no loop:
 * the picture is the one still moment.
 *
 * The drill is this screen with the name, the sentences and the switches hidden, and four
 * names to choose from (drill.ts makes the round). While it asks, the picture's name for a
 * screen reader is what is drawn, in the sentence's words, without the condition. An
 * answer brings the name, the sentences and the switches back. After a wrong answer the two
 * names, the answer's and mine, are a switch for whose picture is shown: each says what it
 * draws in this view, and the plate holds both conditions' sentences.
 *
 * "Not sure" is a fifth answer under the four names: a miss with nothing said, told with the
 * answer alone. Every miss among the ten is asked once more after them, as "Second try 1 of
 * 2", and the score stays the first asking's (drill.ts's `queue` and `tally`). The last
 * patient missed alone is not: once the device holds the miss it waits for the next day.
 *
 * The drill remembers (kept.ts): a first asking missed is kept on this device, and from
 * another day on it is asked early in the round, in no fixed place, on another view than the
 * one it was missed on and beside what it was mistaken for. Nothing says so while it
 * asks: the question is the one any patient gets. A right answer then says when it was missed and that it is let go, and
 * the score says how many are kept, only when they were in fact written. The device holds a
 * record a student: my answer is written beside another student's misses, never over them.
 *
 * A miss leads to its deck (cards.ts): under the score's misses, the decks of mine their
 * sentences are quoted from, each a link to the flashcards stage. The link starts nothing
 * there and writes nothing; a miss whose deck is another role's is said to have none. */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CheckGlyph, CrossGlyph } from "@/components/craft/glyphs.tsx";
import { GameKey } from "@/components/game/GameKey.tsx";
import { motionOk } from "@/components/game/motion.ts";
import { cue } from "@/lib/feedback.ts";
import { BLURS, STILL_AT, move, soften, still } from "./effects.ts";
import { useAuth } from "@/screens/AuthContext";
import { useFlashcardTopics } from "@/hooks/useFlashcards";
import { doors, hrefOf, without } from "./cards.ts";
import { NOT_SURE, asked, here, queue, said, tally, type Question } from "./drill.ts";
import { KEPT_KEY, dayOf, keep, owed, put, readKept, since, whoOf, type Miss } from "./kept.ts";
import { MOVING, OFFERED, VIEWS, plan, type LedgerCondition, type Switch, type View } from "./plan.ts";
import { H, W, drawScene, gazeOf, lightsOf, type Faces } from "./scene.ts";
import ledger from "./sources.json";

const CONDITIONS = OFFERED.map((id) => (ledger.conditions as LedgerCondition[]).find((c) => c.id === id)!);
const CARDS = "tools/flashcards/static_cards.py";
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const nameOf = (id: string) => CONDITIONS.find((c) => c.id === id)!.name;
const ASKED = asked(CONDITIONS).map((c) => c.id);
const listed = (words: string[]) => (words.length === 1 ? words[0] : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);
/* A round of the drill: its questions so far (a miss adds its second try as it is made), and
   the answer given to each one answered. `opening` is the misses of another day it began with, on `day`. */
/* `waits`: the last patient's miss was written to the device and read back, so it can wait
   for the next day (drill.ts's `queue`). */
interface Drill { seed: number; questions: Question[]; answers: string[]; at: number; opening: Miss[]; day: string; waits: boolean }
/* The last write to the device: the question it was for, what the device then held (read
   back), and the miss of another day the answer let go, if it did. */
interface Wrote { at: number; missed: Miss[]; letGo?: Miss }
/* The device's memory. Where a write cannot be read back (a full disk, storage switched
   off) `set` says so. A private window that takes the write and forgets it on closing
   looks like any device: nothing here can tell. */
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); return localStorage.getItem(k) === v; } catch { return false; } },
};

/* A radio group with roving focus: arrows move and choose, as a native one does. The chosen
   one carries a filled dot, so the choice is never colour alone. `wrap` lets a long label
   take a second line where the row is narrow: a condition's name is never cut short. */
function Radios<T extends string>({ label, items, value, onChange, testid, wrap }: {
  label: string; items: Array<{ id: T; label: string; name?: string }>; value: T; onChange: (id: T) => void; testid: string; wrap?: boolean;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const move = (e: KeyboardEvent, i: number) => {
    const last = items.length - 1;
    const next = e.key === "ArrowRight" || e.key === "ArrowDown" ? (i === last ? 0 : i + 1)
      : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (i === 0 ? last : i - 1)
      : e.key === "Home" ? 0 : e.key === "End" ? last : -1;
    if (next < 0) return;
    e.preventDefault();
    onChange(items[next].id);
    refs.current[next]?.focus();
  };
  return (
    <div className={wrap ? "vs-radios vs-radios--wrap" : "vs-radios"} role="radiogroup" aria-label={label} data-testid={testid}>
      {items.map((it, i) => (
        <button
          key={it.id}
          ref={(el) => { refs.current[i] = el; }}
          type="button"
          role="radio"
          aria-checked={it.id === value}
          aria-label={it.name}
          tabIndex={it.id === value ? 0 : -1}
          className="vs-radio"
          data-value={it.id}
          onClick={() => { cue("tap"); onChange(it.id); }}
          onKeyDown={(e) => move(e, i)}
        >
          <span className="vs-radio__dot" aria-hidden="true" />
          <span className="ct-label">{it.label}</span>
        </button>
      ))}
    </div>
  );
}

/* A toggle: a box that holds a tick when it is on, and aria-pressed. */
function Toggle({ on, away, held, onPress, testid, children }: { on: boolean; away?: boolean; held?: boolean; onPress: () => void; testid: string; children: string }) {
  return (
    <button
      type="button"
      className="vs-toggle"
      aria-pressed={on}
      aria-disabled={away || held || undefined}
      data-testid={testid}
      onClick={() => { if (away || held) return; cue("tap"); onPress(); }}
    >
      <span className="vs-toggle__box" aria-hidden="true">{on ? <CheckGlyph /> : null}</span>
      <span className="ct-label">{children}</span>
      {away ? <>{" "}<span className="vs-toggle__away">not drawn here</span></> : null}
    </button>
  );
}

/* The plate: each sentence an effect's label is cut from, once, with every effect's words
   marked wherever that sentence carries them. */
function sentences(switches: Switch[]) {
  return [...new Set(switches.map((s) => s.quote))].map((quote) => {
    const low = quote.toLowerCase();
    const marks = switches.map((s) => ({ at: low.indexOf(s.words.toLowerCase()), len: s.words.length }))
      .filter((m) => m.at >= 0).sort((a, b) => a.at - b.at);
    const parts: Array<{ text: string; marked: boolean }> = [];
    let from = 0;
    for (const m of marks) {
      if (m.at < from) continue; // inside a longer mark already made
      if (m.at > from) parts.push({ text: quote.slice(from, m.at), marked: false });
      parts.push({ text: quote.slice(m.at, m.at + m.len), marked: true });
      from = m.at + m.len;
    }
    if (from < quote.length) parts.push({ text: quote.slice(from), marked: false });
    const file = switches.find((s) => s.quote === quote)!.file;
    return { quote, parts, from: file === CARDS ? "From your flashcards" : "From the knowledge base" };
  });
}

export function VisionScreen() {
  const [condition, setCondition] = useState(CONDITIONS[0]);
  const [view, setView] = useState<View>("board");
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const [healthy, setHealthy] = useState(false);
  const [faces, setFaces] = useState<Faces | null>(null);
  const [more, setMore] = useState(false);
  const [drill, setDrill] = useState<Drill | null>(null);
  const { user } = useAuth();
  /* My decks, for the doors under the score. Read when the screen opens, so the score is not
     drawn twice; if the read fails there are no doors and the score is as it was. */
  const { data: decks } = useFlashcardTopics();
  const who = user ? whoOf(user.studentId) : null;
  const [wrote, setWrote] = useState<Wrote | null>(null); // null until a write is read back
  const taken = useRef(""); // the question whose answer has been taken: one answer, one write
  const heading = useRef<HTMLHeadingElement>(null); // the question, the verdict or the score: where focus goes when it changes
  const [calm, setCalm] = useState(true); // no loop until motion is known to be welcome
  const began = useRef<number | null>(null); // when the first moving picture was shown
  const latest = useRef(0); // the last moment painted: the picture's clock never runs back
  const canvas = useRef<HTMLCanvasElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const kept = useRef<Partial<Record<View, { healthy: Uint8ClampedArray; soft?: Uint8ClampedArray }>>>({});

  /* The drill. Asking: the question on screen has no answer yet. Told: it has. Done: the
     round is over and the score is shown, over the healthy corridor and no patient's. */
  const question = drill && drill.at < drill.questions.length ? drill.questions[drill.at] : null;
  const asking = question !== null && drill!.answers.length === drill!.at;
  const done = drill !== null && question === null;
  const well = healthy || done;
  /* What I chose, once the answer is told and it was another: the second picture to compare. */
  const given = question && !asking ? drill!.answers[drill!.at] : null;
  const mine = given !== null && given !== question!.id && given !== NOT_SURE ? given : null;
  /* The ten, and where a second try stands among the second tries. */
  const ten = drill ? drill.questions.filter((q) => !q.back).length : 0;
  const movedView = question?.back ? drill!.questions.find((q) => q.id === question.id)!.view !== question.view : false;
  /* The condition that is not in the picture, of the answer and mine: its sentences go under. */
  const other = mine === null ? null : CONDITIONS.find((c) => c.id === (condition.id === mine ? question!.id : mine))!;
  const otherPlate = useMemo(() => (other ? sentences(plan(other, view, new Set(), false).switches) : []), [other, view]);

  const p = useMemo(() => plan(condition, view, off, well), [condition, view, off, well]);
  const plate = useMemo(() => sentences(p.switches), [p.switches]);
  const ops = p.ops.join(" ");

  /* The picture's words are in the screen's own faces, and no face is preloaded: ask for
     them, then draw. If they are slow the picture is drawn in what there is after a second
     and a half, and drawn again when they come. */
  useEffect(() => {
    const style = getComputedStyle(canvas.current!);
    const f = { display: style.getPropertyValue("--ct-font-display").trim(), text: style.getPropertyValue("--ct-font-text").trim() };
    let live = true;
    const draw = () => { if (live) { kept.current = {}; setFaces({ ...f }); } };
    const slow = setTimeout(draw, 1500);
    const arrived = () => { clearTimeout(slow); draw(); };
    Promise.all([document.fonts.load(`700 40px ${f.display}`), document.fonts.load(`700 34px ${f.text}`), document.fonts.load(`400 17px ${f.text}`)]).then(arrived, arrived);
    return () => { live = false; clearTimeout(slow); };
  }, []);

  /* Reduced motion, from the system or from the app's own switch (html[data-motion]). */
  useEffect(() => {
    const read = () => setCalm(!motionOk());
    read();
    const system = window.matchMedia("(prefers-reduced-motion: reduce)");
    system.addEventListener("change", read);
    const app = new MutationObserver(read);
    app.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
    return () => { system.removeEventListener("change", read); app.disconnect(); };
  }, []);

  /* Paint: the view's healthy picture (drawn once and kept), then the plan's operations. The
     blur is the one slow step, so it is kept too, the first time a view needs it. What does
     not move is made once per choice; what moves is drawn over it, once if motion is reduced
     and every frame otherwise, on one clock so a switch does not start the flashes again. */
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d", { willReadFrequently: true });
    if (!el || !ctx || !faces) return;
    let pic = kept.current[view];
    if (!pic) {
      const style = getComputedStyle(el);
      drawScene(ctx, view, (name) => style.getPropertyValue(name), faces);
      pic = { healthy: ctx.getImageData(0, 0, W, H).data };
      kept.current[view] = pic;
    }
    const list = ops ? ops.split(" ") : [];
    if (!pic.soft && list.some((op) => BLURS.includes(op))) pic.soft = soften(pic.healthy, W, H);
    const rest = still(pic.healthy, W, H, list, lightsOf(view), pic.soft, gazeOf(view));
    const image = ctx.createImageData(W, H);
    const loop = !calm && list.some((op) => (MOVING as string[]).includes(op));
    /* A frame's time is when the frame began, a press's is now, which is later: the next
       frame after a press would step back and a rising flash would flicker. */
    const paint = (now: number) => {
      const at = latest.current = Math.max(now, latest.current);
      move(image.data, rest, W, H, list, loop ? STILL_AT + (at - (began.current ??= at)) / 1000 : STILL_AT);
      ctx.putImageData(image, 0, 0);
    };
    paint(performance.now());
    el.dataset.painted = `${view}:${ops}`;
    el.dataset.moving = String(loop);
    if (!loop) return;
    let frame = requestAnimationFrame(function next(now) { paint(now); frame = requestAnimationFrame(next); });
    return () => cancelAnimationFrame(frame);
  }, [view, ops, faces, calm]);

  /* The words under the picture scroll in their own box on a small screen; its foot fades
     while there is more below, so the box shows that it scrolls. What is in the box changes
     with every choice (the line rewraps, a switch gains "not drawn here"), so it is read
     again after each. */
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    const read = () => setMore(el.scrollTop + el.clientHeight < el.scrollHeight - 4);
    read();
    el.addEventListener("scroll", read, { passive: true });
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => { el.removeEventListener("scroll", read); watch.disconnect(); };
  }, [condition, view, off, healthy, drill]);

  /* A miss of another day, got right now and off the device: when it was missed. */
  const let_go = wrote && drill && wrote.at === drill.at && !asking ? wrote.letGo : undefined;

  const score = drill ? tally(drill.questions, drill.answers) : null;
  const unsure = score ? score.missed.filter((m) => m.chosen === NOT_SURE).length : 0;
  /* The decks the misses' sentences are quoted from, and the misses with no deck of mine. */
  const missedIds = done && decks && decks.length > 0 ? score!.missed.map((m) => m.id) : [];
  const shelf = doors(missedIds, CONDITIONS, decks ?? []);
  const shelfless = without(missedIds, CONDITIONS, decks ?? []);
  const show = (q: Question) => {
    setCondition(CONDITIONS.find((c) => c.id === q.id)!);
    setView(q.view);
    setOff(new Set());
    setHealthy(false);
  };
  const begin = () => {
    const seed = Date.now() % 2147483647;
    const base = who ? readKept(store.get(KEPT_KEY), who, ASKED) : [];
    const day = dayOf(Date.now());
    const opening = owed(base, day);
    const questions = queue(CONDITIONS, seed, [], opening);
    setWrote(null);
    taken.current = "";
    setDrill({ seed, questions, answers: [], at: 0, opening, day, waits: false });
    show(questions[0]);
  };
  /* Leaving is the explore screen on the condition that was asked, whichever picture was shown. */
  const leave = () => {
    if (question && question.id !== condition.id) see(question.id, true);
    setOff(new Set());
    setDrill(null);
    setHealthy(false);
  };
  /* An answer is given once, and is told beside the patient's picture, not the healthy eye's. */
  const answer = (id: string) => {
    const d = drill, mark = d ? `${d.seed}:${d.at}` : "";
    if (!d || d.answers.length !== d.at || taken.current === mark) return;
    taken.current = mark;
    toldAt.current = performance.now();
    const answers = [...d.answers, id];
    const q = d.questions[d.at];
    let ok = false;
    /* The device is read again for every answer and only this answer is applied to it:
       another tab's round may have written since this one began. */
    if (who) {
      const raw = store.get(KEPT_KEY);
      const held = readKept(raw, who, ASKED);
      const missed = keep(held, [q], [id], d.day);
      ok = store.set(KEPT_KEY, put(raw, who, missed, ASKED));
      setWrote(ok ? { at: d.at, missed, letGo: !q.back && id === q.id ? held.find((m) => m.id === q.id && m.day !== d.day) : undefined } : null);
    }
    /* The last of the ten, missed: it may wait for the next day only if the device now holds it. */
    const waits = d.at === ten - 1 ? ok && id !== q.id : d.waits;
    setDrill({ ...d, answers, waits, questions: queue(CONDITIONS, d.seed, answers, d.opening, waits) });
    setHealthy(false);
  };
  /* After a wrong answer: show the answer's picture or my own answer's, in the view I am on. */
  const rows = useRef<Array<HTMLButtonElement | null>>([]);
  /* A row takes no press in the half second after the answer (a second tap on an option
     lands where the rows then are, and the answer's picture is the one shown first), and none
     once the round has moved on. The row already in the picture keeps its switches. */
  const toldAt = useRef(0);
  const movedAt = useRef(0); // when the round last moved on: "Another round" is drawn under "See my score"
  const moved = useRef(false);
  moved.current = false;
  const see = (id: string, leaving = false) => {
    if (!leaving && (moved.current || performance.now() - toldAt.current < 500)) return;
    if (!leaving && !well && condition.id === id) return;
    setCondition(CONDITIONS.find((c) => c.id === id)!);
    setOff(new Set());
    setHealthy(false);
  };
  /* The round ends on the last patient asked, with every switch on, whichever picture was
     shown: that is the condition the explore screen opens on when the drill is left. */
  const next = () => {
    if (!drill || !question) return;
    /* The key is drawn at the top of the box, where an answer can have been: in the half
       second after the answer it takes no press, or a second tap would skip the verdict. */
    if (performance.now() - toldAt.current < 500) return;
    moved.current = true;
    movedAt.current = performance.now();
    const at = drill.at + 1;
    setDrill({ ...drill, at });
    if (at < drill.questions.length) show(drill.questions[at]);
    else if (question.id !== condition.id) see(question.id, true);
    else setOff(new Set());
  };
  /* A new question, a verdict and the score each take the focus, so a screen reader reads
     them and the keyboard goes on from there. Not on entering the screen. */
  const stage = drill ? `${drill.seed}:${drill.at}:${drill.answers.length}` : "";
  const was = useRef("");
  useEffect(() => {
    /* The box starts each of them from its top: the fifth answer can be a scroll away, and
       the key that moves on is drawn at the top. */
    if (stage && stage !== was.current) { panel.current?.scrollTo(0, 0); heading.current?.focus({ preventScroll: true }); }
    was.current = stage;
  }, [stage]);

  const pick = (id: string) => {
    setCondition(CONDITIONS.find((c) => c.id === id)!);
    setOff(new Set());
    setHealthy(false);
  };
  /* Pressing a switch is asking to see the condition, so it leaves the healthy eye. In the
     half second after an answer a switch takes no press: it is drawn where the lower answers
     were, and a second tap on one would take an effect out of the picture just told. */
  const flip = (kind: string) => {
    if (drill && performance.now() - toldAt.current < 500) return;
    setOff((was) => { const next = new Set(was); if (!next.delete(kind)) next.add(kind); return next; });
    setHealthy(false);
  };

  return (
    <div className="vs gm-dark" data-surface="dark" data-testid="vision-root">
      <div className="vs-stage">
        <h1 className="gm-sr">Through their eyes</h1>
        <canvas
          ref={canvas}
          className="vs-scene"
          width={W}
          height={H}
          role="img"
          aria-label={asking && !well ? said(condition, view) : p.line}
          data-testid="vision-scene"
          data-clear={p.clear}
        />
        <div className="vs-bar">
          <Radios label="View" items={VIEWS.map((v) => ({ id: v.id, label: v.label, name: cap(v.place) }))} value={view} onChange={setView} testid="vision-views" />
          <Toggle on={well} held={done} onPress={() => setHealthy((h) => !h)} testid="vision-healthy">Healthy eye</Toggle>
          <button type="button" className="vs-toggle vs-door" data-testid="vision-drill-door" onClick={() => { cue("tap"); if (drill) leave(); else begin(); }}>
            <span className="ct-label">{drill ? "Leave the drill" : "Test me"}</span>
          </button>
        </div>
      </div>
      <div className="vs-panel" ref={panel} data-more={more} data-testid="vision-panel">
        {drill ? (
          <div className="vs-drill" data-testid="vision-drill" data-seed={drill.seed} data-stage={done ? "done" : asking ? "asking" : "told"}>
            {question ? (
              <>
                {asking
                  ? <h2 className="vs-drill__h" tabIndex={-1} ref={heading} aria-describedby="vs-drill-hint" data-testid="vision-drill-question">Which of these does the picture show?</h2>
                  : <h2 className="vs-drill__h" tabIndex={-1} ref={heading} aria-describedby={let_go ? "vs-drill-kept" : undefined} data-testid="vision-drill-verdict">{given === question.id ? "Right." : given === NOT_SURE ? "Here is the answer." : "Not this one."}</h2>}
                {/* Said with the verdict and never with the question: told beforehand, it would
                    pick the answer out of the four. Only once it is off the device. */}
                {let_go ? <p className="vs-drill__kept" id="vs-drill-kept" data-testid="vision-drill-kept">You missed this one {since(let_go.day, drill.day)}. It no longer comes early in your round.</p> : null}
                {/* After the question or the verdict in the page's order, so the keyboard and a
                    screen reader come to it next; drawn above them, where it is on screen
                    without scrolling. While it asks, the hint shares the count's line: the
                    fifth answer needs the line it had. */}
                <div className="vs-drill__top">
                  <p className="vs-drill__count" data-testid="vision-drill-count">{question.back ? `Second try ${drill.at - ten + 1} of ${drill.questions.length - ten}` : `Patient ${drill.at + 1} of ${ten}`}</p>
                  {asking ? (question.back
                    ? <p className="vs-drill__hint vs-drill__hint--back" id="vs-drill-hint" data-testid="vision-drill-hint">Missed earlier this round.{movedView ? " This is another view." : null}</p>
                    : <p className="vs-drill__hint" id="vs-drill-hint" data-testid="vision-drill-hint">Try all three views.</p>
                  ) : <GameKey tone="cream" onClick={next} data-testid="vision-drill-next">{drill.at + 1 < drill.questions.length ? "Next patient" : "See my score"}</GameKey>}
                </div>
                {asking ? (
                    <div className="vs-opts" role="group" aria-label="Answers" data-testid="vision-drill-options">
                      {question.options.map((id) => (
                        <button key={id} type="button" className="vs-opt" data-value={id} onClick={() => { cue("tap"); answer(id); }}>
                          <span className="ct-label">{nameOf(id)}</span>
                        </button>
                      ))}
                      {/* The fifth answer, for a student who does not know: a miss with nothing said. */}
                      <button type="button" className="vs-opt vs-opt--unsure" data-value={NOT_SURE} data-testid="vision-drill-unsure" onClick={() => { cue("tap"); answer(NOT_SURE); }}>
                        <span className="ct-label">Not sure</span>
                      </button>
                    </div>
                ) : mine === null ? (
                  <dl className="vs-told" data-testid="vision-drill-told">
                    <div className="vs-told__row vs-told__row--answer">
                      <dt className="vs-told__label"><CheckGlyph aria-hidden="true" />The answer</dt>
                      <dd className="vs-told__name">{nameOf(question.id)}</dd>
                    </div>
                  </dl>
                ) : (
                  /* A wrong answer: the two names are a switch for whose picture is shown. Each
                     says what it draws in this view, so the difference is on screen at once;
                     under the healthy eye neither is in the picture. */
                  <div className="vs-told" role="radiogroup" aria-label="Picture shown" data-testid="vision-drill-contrast">
                    {[question.id, mine].map((id, i) => {
                      const on = !well && condition.id === id;
                      return (
                        <button
                          key={id}
                          ref={(el) => { rows.current[i] = el; }}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          tabIndex={on || (well && i === 0) ? 0 : -1}
                          className={i === 0 ? "vs-told__row vs-told__row--answer" : "vs-told__row vs-told__row--said"}
                          data-value={id}
                          onClick={() => { cue("tap"); see(id); }}
                          onKeyDown={(e) => {
                            const to = ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"].includes(e.key) ? 1 - i : e.key === "Home" ? 0 : e.key === "End" ? 1 : -1;
                            if (to < 0) return;
                            e.preventDefault();
                            see(to === 0 ? question.id : mine);
                            rows.current[to]?.focus();
                          }}
                        >
                          <span className="vs-told__label">{i === 0 ? <CheckGlyph aria-hidden="true" /> : <CrossGlyph aria-hidden="true" />}{i === 0 ? "The answer" : "Your answer"}</span>
                          <span className="vs-told__name">{nameOf(id)}</span>
                          <span className="vs-told__here">{here(CONDITIONS.find((c) => c.id === id)!, view)}</span>
                          <span className="vs-told__state"><span className="vs-radio__dot" aria-hidden="true" />{on ? "In the picture now" : "Show this picture"}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <>
                <h2 className="vs-drill__h" tabIndex={-1} ref={heading} aria-describedby={wrote && wrote.missed.length > 0 ? "vs-drill-kept" : undefined} data-testid="vision-drill-score">{score!.right} of {score!.of} right.{unsure > 0 ? ` ${unsure} not sure.` : null}</h2>
                {/* Only what was in fact written and read back: a device that took no write promises nothing. */}
                {wrote && wrote.missed.length > 0 ? <p className="vs-drill__kept" id="vs-drill-kept" data-testid="vision-drill-kept">Kept on this device: {wrote.missed.length} to ask early, the next day you practise.</p> : null}
                <GameKey tone="cream" onClick={() => { if (performance.now() - movedAt.current >= 500) begin(); }} data-testid="vision-drill-again">Another round</GameKey>
                {score!.missed.length > 0 ? (
                  <ul className="vs-missed" data-testid="vision-drill-missed">
                    {score!.missed.map((m) => <li key={m.id}><span>It was</span> <b>{nameOf(m.id)}</b> <span>You said</span> <b>{m.chosen === NOT_SURE ? "Not sure" : nameOf(m.chosen)}</b> <span>Second try</span> <b>{m.again === undefined ? "Waits for the next day you practise" : m.again ? "Right" : "Missed again"}</b></li>)}
                  </ul>
                ) : null}
                {/* After the misses, so a late read of the decks moves nothing already read. */}
                {shelf.length + shelfless.length > 0 ? (
                  <div className="vs-decks" data-testid="vision-drill-decks">
                    {shelf.length > 0 ? (
                      <>
                        <h3 className="vs-decks__h">Your notes on these are from</h3>
                        <ul>
                          {shelf.map((d) => (
                            <li key={d.key}>
                              <Link href={hrefOf(d.key)} className="vs-deck" aria-label={`${d.label}, flashcard deck`} aria-describedby={`vs-deck-${d.key}`} data-value={d.key} onClick={() => cue("tap")}>{d.label}</Link>
                              <span id={`vs-deck-${d.key}`}>You missed {listed(d.names)}.</span>
                            </li>
                          ))}
                        </ul>
                        <p data-testid="vision-drill-decks-note">Opens the deck in Flashcards. You start it yourself, and the cards it deals may not hold these sentences.</p>
                      </>
                    ) : null}
                    {shelfless.length > 0 ? <p data-testid="vision-drill-nodeck">The sentences on {listed(shelfless)} are not from any deck of yours.</p> : null}
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : null}
        <p className={asking || done ? "vs-line gm-sr" : "vs-line"} role="status" data-testid="vision-line">{asking && !well ? said(condition, view) : p.line}</p>
        {asking || done ? null : <div className="vs-switches" role="group" aria-label={`Effects: ${condition.name}`} data-testid="vision-switches">
          {p.switches.map((s) => (
            <Toggle key={s.kind} on={s.on} away={!s.here} onPress={() => flip(s.kind)} testid={`vision-switch-${s.kind}`}>{cap(s.words)}</Toggle>
          ))}
        </div>}
        {asking || done ? null : <section className="vs-plate" aria-labelledby="vs-plate-h" data-testid="vision-plate">
          <h2 className="vs-plate__h" id="vs-plate-h">Your notes say</h2>
          {other ? <h3 className="vs-plate__h" data-testid="vision-plate-name">{condition.name}</h3> : null}
          {plate.map((q) => (
            <figure key={q.quote} className="vs-quote">
              <blockquote>
                {q.parts.map((part, i) => (part.marked ? <mark key={i}>{part.text}</mark> : <span key={i}>{part.text}</span>))}
              </blockquote>
              <figcaption>{q.from}</figcaption>
            </figure>
          ))}
          {/* What the sentences name and the picture leaves out: not marked, a mark is a switch. */}
          {p.left ? <p className="vs-plate__left" data-testid="vision-left">{p.left}</p> : null}
          {/* The other of the two I mixed up, by name. Its words are not marked: a mark is a
              switch, and the switches on screen are the picture's. */}
          {other ? (
            <div className="vs-plate__other" data-testid="vision-plate-other">
              <h3 className="vs-plate__h" data-testid="vision-plate-other-name">{other.name}</h3>
              {otherPlate.map((q) => (
                <figure key={q.quote} className="vs-quote">
                  <blockquote>{q.quote}</blockquote>
                  <figcaption>{q.from}</figcaption>
                </figure>
              ))}
            </div>
          ) : null}
          <p className="vs-plate__note">
            How each effect looks here, and how strong, is an illustration: your notes name it and do not describe it.
            {/* A flash that stays could be taken for a lamp, so a still picture says that it is one. */}
            {calm && p.ops.some((op) => MOVING.includes(op)) ? <span data-testid="vision-still"> Reduced motion is on: the flashes and the floaters are shown still.</span> : null}
          </p>
        </section>}
        {drill ? null : <Radios label="Condition" items={CONDITIONS.map((c) => ({ id: c.id, label: c.name }))} value={condition.id} onChange={pick} testid="vision-conditions" wrap />}
      </div>
    </div>
  );
}
