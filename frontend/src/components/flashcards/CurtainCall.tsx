"use client";
/* The curtain call: the score out of ten, the coach's line, the tally, the best combo and
 * the deck's new star. Coins fly to the HUD only when the save has come back, by what the
 * server paid; a practice round flies nothing and a failed save says so.
 *
 * Below 6 out of 10 it is not a win: no cheer, no star, and the gold key is the cards I
 * missed. There is one gold key, for the most useful next step. */
import { forwardRef } from "react";
import { GameKey } from "@/components/game/GameKey.tsx";
import { COACH, comboMultiplier, roundPassed, scoreTier } from "./rules.ts";
import type { RoundState } from "./round.ts";
import { Coin, Confetti, Cross, Host, Stars, Tick } from "./parts.tsx";

export type Payout =
  | { state: "saving" }
  | { state: "paid"; lumens: number; cleared: boolean; why: string | null }
  | { state: "practice" }
  | { state: "failed" };

export interface CurtainCallProps {
  s: RoundState;
  bonus: number;
  payout: Payout;
  /** The rung this round was for ("Glaucoma deck 2 of 5"), or null: a drill, the review mix,
   *  the tutor's cards and practice on a cleared topic have none to win. */
  rung: { label: string; level: number; of: number; won: number } | null;
  reasonAvg: number | null;
  onRetry: () => void;
  onNewDeck: () => void;
  onDrill: () => void;
  onDone: () => void;
}

function reasonLabel(avg: number): string {
  if (avg >= 80) return "strong";
  if (avg >= 55) return "on the right track";
  return "worth another look";
}

export const CurtainCall = forwardRef<HTMLLIElement, CurtainCallProps>(function CurtainCall(p, totalRef) {
  const { s } = p;
  const right = s.marks.filter(Boolean).length;
  const total = s.marks.length;
  const pct = total ? Math.round((right / total) * 100) : 0;
  const missed = s.missed.length;
  const sent = s.pot + p.bonus;
  const passed = roundPassed(right, total);
  const saved = p.payout.state === "paid" ? p.payout : null;
  const main = p.payout.state === "failed" ? "save" : !passed && missed > 0 ? "drill" : "new";
  const gold = (key: typeof main) => (main === key ? { tone: "gold", size: "lg", pulse: true } as const : {});
  const newDeck = <GameKey key="new" {...gold("new")} data-testid="flash-new-deck" onClick={p.onNewDeck}>New deck</GameKey>;
  const drill = missed > 0 && (
    <GameKey key="drill" {...gold("drill")} data-testid="flash-drill" onClick={p.onDrill}>Drill the {missed} you missed</GameKey>
  );
  return (
    <div className="fc-call" data-testid="flash-results" data-payout={p.payout.state}>
      {passed && <Confetti />}
      <Host pose={passed ? "cheer" : "rest"} say={passed ? "Take a bow!" : "That is a round done. Go again?"} />
      <section className="fc-board" aria-label="Curtain call">
        <div className="fc-pips" aria-hidden="true">
          {s.marks.map((ok, i) => <i key={i} className="fc-bulb" data-state={ok ? "right" : "wrong"}>{ok ? <Tick /> : <Cross />}</i>)}
        </div>
        <span className="fc-verdict" data-verdict={passed ? "right" : "open"}>{passed || !p.rung ? "Curtain call" : "Not cleared yet"}</span>
        <p className="fc-score" data-testid="flash-results-score">{right}<small>/{total}</small><span className="gm-sr"> correct</span></p>
        <p className="fc-coach">{COACH[scoreTier(pct)]}</p>
        <ul className="fc-tally">
          <li><b><Coin />{s.pot}</b><span>From cards</span></li>
          <li><b><Coin />{p.bonus}</b><span>Accuracy bonus</span></li>
          <li data-total="true" ref={totalRef} data-testid="flash-paid-total">
            <b><Coin />{p.payout.state === "paid" ? p.payout.lumens : p.payout.state === "saving" ? sent : 0}</b>
            <span>{p.payout.state === "paid" ? "Paid to you" : p.payout.state === "saving" ? "Saving" : "Paid to you"}</span>
          </li>
        </ul>
        {saved?.why && <p className="fc-call__line fc-call__why" data-testid="flash-paid-why">{saved.why}</p>}
        {p.payout.state === "practice" && (
          <p className="fc-call__line" data-testid="flash-practice">
            Practice round: this topic is already cleared, so it pays no Lumens.
          </p>
        )}
        {p.payout.state === "failed" && (
          <p className="fc-call__line fc-call__line--bad" role="alert" data-testid="flash-save-failed">
            This round did not save, so nothing was paid.
          </p>
        )}
        {p.rung && !passed && (
          <p className="fc-call__line" data-testid="flash-not-cleared">
            A deck needs 6 out of 10 to clear. Drill your misses, then play again.
          </p>
        )}
        {p.rung && passed && saved && !saved.cleared && (
          <p className="fc-call__line fc-call__line--bad" role="alert" data-testid="flash-star-failed">
            You passed, but the star did not save. Play this deck again to earn it.
          </p>
        )}
        <p className="fc-call__line">
          Best combo ×{comboMultiplier(s.best)} ({s.best} in a row)
          {p.rung && saved?.cleared && (
            <> · <span data-testid="flash-star">{p.rung.label} deck {p.rung.level} of {p.rung.of} cleared <Stars won={p.rung.won} of={p.rung.of} /></span></>
          )}
          {p.reasonAvg !== null && <> · Your written reasons: {reasonLabel(p.reasonAvg)}</>}
        </p>
      </section>
      <div className="fc-foot">
        {p.payout.state === "failed" && <GameKey {...gold("save")} data-testid="flash-save-retry" onClick={p.onRetry}>Save again</GameKey>}
        {main === "drill" ? [drill, newDeck] : [newDeck, drill]}
        <GameKey tone="cream" data-testid="flash-done" onClick={p.onDone}>Done</GameKey>
      </div>
    </div>
  );
});
