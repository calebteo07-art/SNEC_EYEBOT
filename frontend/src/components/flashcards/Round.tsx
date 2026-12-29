"use client";
/* The stage with the curtains open: pause and the deck's name, Iris on her mark, the board,
 * the four answer keys, the one gold key, and the combo sign.
 *
 * Nothing here scores anything. It dispatches presses to the round reducer (round.ts), which
 * ignores every press that does not belong to the phase it is in, and it draws what comes
 * back. The card in play is its own keyed component, so a new card starts with nothing left
 * over from the last one: no picks, no reason, and the board's back not in the page. */
import { Fragment, useEffect, useRef, useState, type Dispatch, type KeyboardEvent, type MouseEvent } from "react";
import { GameKey } from "@/components/game/GameKey.tsx";
import { motionOk } from "@/components/game/motion.ts";
import { type Flashcard, MAX_REASON_CHARS, XP_ATTEMPT, cardBase, comboMultiplier, stakeFor } from "./rules.ts";
import type { RoundAction, RoundState } from "./round.ts";
import { Bulbs, Coin, Confetti, Cross, Host, Tick, type Pose } from "./parts.tsx";

const ROLL_MS = 900;    // the drum roll before a verdict; a tap skips it
const FLIP_MS = 220;    // half a turn of the board
const SETTLE_MS = 850;  // NEXT is held this long after the flip, so a double tap cannot skip a card
const PIPS_PX = 17;     // how far the ten bulbs stand above the board
const LETTERS = ["a", "b", "c", "d", "e", "f"];

export interface RoundProps {
  s: RoundState;
  dispatch: Dispatch<RoundAction>;
  /** Bumped by a drill, so its first card is a new card even though it is card one again. */
  epoch: number;
  deck: string;
  rung: string;
  labelFor: (tag: string) => string;
  /** The combo and pot the sign shows: held at their old values until the verdict is out. */
  combo: number;
  pot: number;
  say: string;
  pose: Pose;
  burst: string | null;
  /** True while a dialog is up: keys do nothing. */
  frozen: boolean;
  onPause: () => void;
  reasonNote: string | null;
  onReason: (cardId: number, stem: string, text: string, model: string) => void;
}

export function Round(p: RoundProps) {
  const { s, dispatch } = p;
  const card = s.cards[s.idx];
  // A tap anywhere skips the drum roll. The press that locked the answer cannot skip it:
  // it bubbles here in the render that still says "ask".
  const skip = () => { if (s.phase === "roll") dispatch({ type: "rolled" }); };
  return (
    <div className="fc-round" data-testid="flash-round" data-phase={s.phase} onClick={skip}>
      <div className="fc-bar">
        <GameKey className="fc-pause" aria-label="Pause" data-testid="flash-pause" onClick={p.onPause}>
          <svg viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
            <rect x="2" y="1.5" width="3.6" height="11" rx="1.2" /><rect x="8.4" y="1.5" width="3.6" height="11" rx="1.2" />
          </svg>
        </GameKey>
        <span className="fc-bar__deck"><b>{p.deck}</b>{p.rung && <span>{p.rung}</span>}</span>
      </div>
      <Host pose={p.pose} say={p.say} />
      {card && (
        <Card key={`${p.epoch}:${s.idx}`} s={s} card={card} dispatch={dispatch} topic={p.labelFor(card.tag)}
          combo={p.combo} frozen={p.frozen} reasonNote={p.reasonNote} onReason={p.onReason} />
      )}
      <div className="fc-sign" role="group" aria-label="Combo" data-testid="flash-sign">
        <span className="fc-sign__name" aria-hidden="true">Combo</span>
        <span className="fc-sign__x" data-testid="flash-combo-x">×{comboMultiplier(p.combo)}</span>
        <Bulbs n={5} lit={Math.min(5, p.combo)} className="fc-sign__bulbs" />
        <span className="fc-sign__run" data-testid="flash-run">{p.combo} in a row</span>
        <span className="fc-sign__pot" data-testid="flash-pot">
          <Coin /><span>{p.pot}</span><small>pot</small>
        </span>
        {p.burst && <span key={p.burst + p.combo} className="fc-sign__burst" data-testid="flash-burst" aria-hidden="true">{p.burst}</span>}
      </div>
    </div>
  );
}

interface CardProps {
  s: RoundState;
  card: Flashcard;
  dispatch: Dispatch<RoundAction>;
  topic: string;
  combo: number;
  frozen: boolean;
  reasonNote: string | null;
  onReason: RoundProps["onReason"];
}

function Card({ s, card, dispatch, topic, combo, frozen, reasonNote, onReason }: CardProps) {
  const [picks, setPicks] = useState<number[]>([]);
  const [reason, setReason] = useState("");
  const [face, setFace] = useState<"front" | "out" | "back">("front");
  const [ready, setReady] = useState(false);
  const [below, setBelow] = useState("");
  const boardRef = useRef<HTMLElement>(null);
  const multi = card.qtype === "multi";
  const locked = s.phase !== "ask";
  const verdict = s.phase === "verdict";
  const picked = locked ? s.picked : picks;

  // The drum roll, then the board turns: out to its edge, the other side in.
  useEffect(() => {
    if (s.phase !== "roll") return;
    const t = setTimeout(() => dispatch({ type: "rolled" }), motionOk() ? ROLL_MS : 250);
    return () => clearTimeout(t);
  }, [s.phase, dispatch]);
  useEffect(() => {
    if (!verdict) return;
    if (!motionOk()) { setFace("back"); return; }
    setFace("out");
    const t = setTimeout(() => setFace("back"), FLIP_MS);
    return () => clearTimeout(t);
  }, [verdict]);
  // A card starts from its top, however far down the last one was read.
  useEffect(() => { boardRef.current?.closest(".fc-round")?.scrollTo(0, 0); }, []);
  // While the board is edge-on, bring my own wrong answer into view. A phone that has to scroll
  // for it goes all the way to the board's top, so nothing is left half cut.
  useEffect(() => {
    if (face !== "back") return;
    const board = boardRef.current;
    const round = board?.closest(".fc-round");
    if (!board || !round) return;
    round.scrollTo(0, 0);
    round.querySelector('.fc-opt[data-verdict="wrong"]')?.scrollIntoView({ block: "nearest" });
    if (round.scrollTop > 0) round.scrollBy(0, board.getBoundingClientRect().top - round.getBoundingClientRect().top - PIPS_PX);
  }, [face]);
  // What the gold key is standing in front of. On a short phone a pick-all card can hide its
  // last choice, or the right answer I missed, and nothing else says there is one.
  useEffect(() => {
    const round = boardRef.current?.closest(".fc-round");
    if (!round) return;
    const count = () => {
      const key = round.querySelector(".fc-foot .gm-key")?.getBoundingClientRect().top;
      const hidden = key === undefined ? [] : [...round.querySelectorAll(".fc-opt")].filter((el) => el.querySelector(".fc-opt__text")!.getBoundingClientRect().bottom > key);
      const missed = multi ? hidden.filter((el) => el.matches('[data-verdict="right"][aria-checked="false"]')).length : 0;
      setBelow(!hidden.length ? "" : missed ? `${missed} missed, ${hidden.length} below` : `${hidden.length} more below`);
    };
    count();
    const sized = new ResizeObserver(count);
    sized.observe(round);
    round.addEventListener("scroll", count, { capture: true, passive: true }); // the answers' own scroller too
    return () => { sized.disconnect(); round.removeEventListener("scroll", count, { capture: true }); };
  }, [face, s.phase, multi]);
  useEffect(() => {
    if (face !== "back") return;
    const t = setTimeout(() => setReady(true), SETTLE_MS);
    return () => clearTimeout(t);
  }, [face]);

  // What the card paid leaves the board for the pot.
  useEffect(() => {
    if (face !== "back" || s.correct === null || !motionOk()) return;
    const from = boardRef.current?.querySelector(".fc-paid");
    const to = boardRef.current?.closest(".fc-round")?.querySelector('[data-testid="flash-pot"]');
    if (!from || !to) return;
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    const chip = document.createElement("span");
    chip.className = "fc-flychip";
    chip.setAttribute("aria-hidden", "true");
    chip.textContent = `+${s.paid}`;
    chip.style.left = `${a.left + a.width / 2}px`;
    chip.style.top = `${a.top + a.height / 2}px`;
    boardRef.current?.closest(".fc")?.appendChild(chip);
    const fly = chip.animate([
      { transform: "translate(-50%, -50%) scale(1)", opacity: 1 },
      { transform: `translate(calc(-50% + ${b.left + b.width / 2 - a.left - a.width / 2}px), calc(-50% + ${b.top + b.height / 2 - a.top - a.height / 2}px)) scale(0.6)`, opacity: 0.2 },
    ], { duration: 520, delay: 180, easing: "cubic-bezier(0.5, 0, 0.3, 1)", fill: "both" });
    fly.onfinish = () => chip.remove();
    return () => { fly.cancel(); chip.remove(); };
  }, [face, s.correct, s.paid]);

  const pick = (i: number) => {
    if (locked || card.freeText || i >= card.options.length) return;
    if (!multi) { dispatch({ type: "lock", selected: [i] }); return; }
    setPicks((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]));
  };
  // Reveal sends my reason for marking once: two presses in one task both see the "reason"
  // phase, so the latch is a ref. This component is keyed by card, so it resets with the card.
  const revealed = useRef(false);
  const reveal = () => {
    if (revealed.current || s.phase !== "reason") return;
    revealed.current = true;
    const text = reason.trim();
    if (text) onReason(card.id, card.stem, text, card.explanation);
    dispatch({ type: "reveal" });
  };
  const next = () => { if (ready) dispatch({ type: "next" }); };

  // 1 to 4 and A to D pick an answer; Enter and → move on once NEXT is live. Never while a
  // dialog is up, and never from inside the reason box.
  useEffect(() => {
    if (frozen) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT")) return;
      if (s.phase === "ask" && !card.freeText) {
        const k = e.key.toLowerCase();
        const i = /^[1-6]$/.test(k) ? Number(k) - 1 : LETTERS.indexOf(k);
        if (i >= 0 && i < card.options.length) { e.preventDefault(); pick(i); }
        return;
      }
      if (verdict && ready && !card.freeText && (e.key === "Enter" || e.key === "ArrowRight")) {
        e.preventDefault();
        dispatch({ type: "next" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const last = s.idx === s.cards.length - 1;
  const stake = stakeFor(card, combo);
  const base = s.correct ? cardBase(card.difficulty) : XP_ATTEMPT;
  const mult = s.correct && !card.freeText ? comboMultiplier(s.combo) : 1;
  const back = face === "back";

  return (
    <Fragment>
      {verdict && s.correct === true && <Confetti />}
      <section className="fc-board" ref={boardRef} data-face={back ? "back" : "front"} data-flip={face}
        data-roll={s.phase === "roll"} data-testid={back ? "flash-reveal-back" : "flash-board"} aria-label={`Question ${s.idx + 1} of ${s.cards.length}`}>
        <div className="fc-pips" aria-hidden="true">
          {s.cards.map((_, i) => {
            // The card in play keeps its white ring until the verdict is out.
            const done = i < s.idx || (i === s.idx && verdict && s.correct !== null);
            const state = done ? (s.marks[i] ? "right" : "wrong") : i === s.idx ? "now" : undefined;
            return <i key={i} className="fc-bulb" data-state={state}>{state === "right" ? <Tick /> : state === "wrong" ? <Cross /> : null}</i>;
          })}
        </div>
        <div className="fc-board__in">
        {!back ? (
          <>
            <div className="fc-board__top">
              <span className="fc-tag fc-tag--count">Q {s.idx + 1}/{s.cards.length}</span>
              <span className="fc-tag fc-tag--topic">{topic}</span>
              {multi && <span className="fc-tag fc-tag--multi" data-testid="flash-multi">Select all</span>}
              <span className="fc-stake" data-testid="flash-stake"><Coin />+{stake}<span className="gm-sr"> Lumens for a right answer</span></span>
            </div>
            <p className="fc-stem" data-testid="flash-stem">{card.stem}</p>
            {s.phase === "reason" && (
              <label className="fc-reason">
                <span className="fc-why__label">Why? One sentence, if you like</span>
                <textarea data-testid="flash-reason" rows={2} maxLength={MAX_REASON_CHARS} value={reason} autoFocus
                  placeholder="The tutor reads it and leaves you a note."
                  onChange={(e) => setReason(e.target.value.slice(0, MAX_REASON_CHARS))} />
              </label>
            )}
          </>
        ) : (
          <>
            {!card.freeText && s.correct !== null && (
              <>
                <span className="fc-verdict" data-verdict={s.correct ? "right" : "wrong"} data-testid="flash-verdict">
                  {s.correct ? <Tick /> : <Cross />}{s.correct ? "Perfect!" : "Miss"}
                </span>
                <p className="fc-paid" data-testid="flash-paid">
                  <span><Coin />+{s.paid}</span>
                  <small>{s.correct ? (mult > 1 ? `${base} for the card × ${mult} combo` : `${base} for the card`) : "For trying. The combo starts again."}</small>
                </p>
              </>
            )}
            <span className="fc-why__label">{card.freeText ? "Answer" : "Why"}</span>
            <p className="fc-why" data-testid="flash-why">{card.explanation}</p>
            {card.requiresExplanation && reasonNote && <p className="fc-note" data-testid="flash-reason-note">{reasonNote}</p>}
          </>
        )}
        </div>
      </section>

      <div className="fc-answers" role={multi ? "group" : "radiogroup"} aria-label={multi ? "Answers: select all that apply" : "Answers"}>
        {!card.freeText && card.options.map((text, i) => {
          const mine = picked.includes(i);
          const v = verdict ? (card.correct.includes(i) ? "right" : mine ? "wrong" : "other") : undefined;
          const say = v === "right" ? (mine ? "Your answer · correct" : multi ? "Correct · you missed it" : "Correct answer") : v === "wrong" ? "Your answer" : null;
          return (
            <div key={i} className="fc-opt" role={multi ? "checkbox" : "radio"} tabIndex={locked ? -1 : 0}
              aria-checked={mine} aria-disabled={locked || undefined} data-verdict={v} data-opt={i} data-testid="flash-option"
              onClick={(e: MouseEvent) => { if (!locked) { e.stopPropagation(); pick(i); } }}
              onKeyDown={(e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); pick(i); } }}>
              <span className="fc-opt__face">
                <span className="fc-lamp" aria-hidden="true">
                  {v === "right" ? <Tick /> : v === "wrong" ? <Cross /> : !v && mine ? <Tick /> : LETTERS[i]}
                </span>
                <span className="fc-opt__text" data-ct-answer>{say && <span className="fc-opt__say">{say}</span>}{text}</span>
              </span>
            </div>
          );
        })}
      </div>

      <div className="fc-foot">
        {s.phase === "ask" && multi && (
          <GameKey tone="gold" size="lg" disabled={picks.length === 0} data-testid="flash-lock"
            onClick={(e) => { e.stopPropagation(); dispatch({ type: "lock", selected: picks }); }}>Lock in</GameKey>
        )}
        {s.phase === "ask" && card.freeText && (
          <GameKey tone="gold" size="lg" data-testid="flash-reveal" onClick={(e) => { e.stopPropagation(); dispatch({ type: "show" }); }}>Show answer</GameKey>
        )}
        {s.phase === "reason" && (
          <GameKey tone="gold" size="lg" data-testid="flash-reveal-model" onClick={(e) => { e.stopPropagation(); reveal(); }}>Reveal</GameKey>
        )}
        {verdict && card.freeText && (
          <>
            <GameKey tone="cream" size="lg" disabled={!ready} data-testid="flash-mark-miss" onClick={() => dispatch({ type: "mark", got: false })}>Missed it</GameKey>
            <GameKey tone="gold" size="lg" disabled={!ready} data-testid="flash-mark-got" onClick={() => dispatch({ type: "mark", got: true })}>Got it</GameKey>
          </>
        )}
        {verdict && !card.freeText && (
          <GameKey tone="gold" size="lg" pulse={ready} disabled={!ready} data-testid="flash-advance" onClick={next}>{last ? "Finish" : "Next"}</GameKey>
        )}
        {below && <span className="fc-more" data-testid="flash-more" aria-hidden="true">{below}</span>}
      </div>
    </Fragment>
  );
}
