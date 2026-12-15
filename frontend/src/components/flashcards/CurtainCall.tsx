"use client";
/* The curtain call: the score out of ten, the coach's line, the tally, the best combo and
 * the deck's new star. Coins fly to the HUD only when the save has come back, by what the
 * server paid; a practice round flies nothing and a failed save says so. */
import { forwardRef } from "react";
import { GameKey } from "@/components/game/GameKey.tsx";
import { COACH, comboMultiplier, scoreTier } from "./rules.ts";
import type { RoundState } from "./round.ts";
import { Coin, Confetti, Cross, Host, Stars, Tick } from "./parts.tsx";

export type Payout =
  | { state: "saving" }
  | { state: "paid"; lumens: number }
  | { state: "practice" }
  | { state: "failed" };

export interface CurtainCallProps {
  s: RoundState;
  bonus: number;
  payout: Payout;
  /** "Glaucoma deck 2 of 5 cleared", with its stars, when this round cleared a rung. */
  cleared: { label: string; level: number; of: number; won: number } | null;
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
  return (
    <div className="fc-call" data-testid="flash-results" data-payout={p.payout.state}>
      {pct >= 60 && <Confetti />}
      <Host pose={pct >= 60 ? "cheer" : "rest"} say={pct >= 60 ? "Take a bow!" : "That is a round done. Go again?"} />
      <section className="fc-board" aria-label="Curtain call">
        <div className="fc-pips" aria-hidden="true">
          {s.marks.map((ok, i) => <i key={i} className="fc-bulb" data-state={ok ? "right" : "wrong"}>{ok ? <Tick /> : <Cross />}</i>)}
        </div>
        <span className="fc-verdict" data-verdict="right">Curtain call</span>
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
        <p className="fc-call__line">
          Best combo ×{comboMultiplier(s.best)} ({s.best} in a row)
          {p.cleared && <> · {p.cleared.label} deck {p.cleared.level} of {p.cleared.of} cleared <Stars won={p.cleared.won} of={p.cleared.of} /></>}
          {p.reasonAvg !== null && <> · Your written reasons: {reasonLabel(p.reasonAvg)}</>}
        </p>
      </section>
      <div className="fc-foot">
        <GameKey tone="gold" size="lg" pulse data-testid="flash-new-deck" onClick={p.onNewDeck}>New deck</GameKey>
        {p.payout.state === "failed" && <GameKey data-testid="flash-save-retry" onClick={p.onRetry}>Save again</GameKey>}
        {missed > 0 && <GameKey data-testid="flash-drill" onClick={p.onDrill}>Drill the {missed} you missed</GameKey>}
        <GameKey tone="cream" data-testid="flash-done" onClick={p.onDone}>Done</GameKey>
      </div>
    </div>
  );
});
