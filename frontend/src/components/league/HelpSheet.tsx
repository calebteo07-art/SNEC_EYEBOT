"use client";
/* "How the League works", behind the league card's (?). Not mocked: the lock asks it to explain
 * P and #, and why "to pass" can be one more than the gap. Everything it states about pay comes
 * off the payload's own ladder, never a copy of it. */
import type { ReactNode } from "react";
import { Sheet } from "@/components/craft/Sheet.tsx";
import { GameKey } from "@/components/game/GameKey.tsx";
import { DIVISION_NAMES, multLabel } from "./league.ts";
import { TIER } from "./parts.tsx";

/** What moves up, said for the league I am in: the summit and a league of one have no warp line,
 *  so they are never told they can cross it. `promote` is null until the board is read. */
function upLine(promote: number | null, top: boolean, league: string): ReactNode {
  const line = <b>warp line</b>;
  if (top) return <>{league} is the top league, so it has no {line}: nobody moves up from here.</>;
  if (promote === 0) return <>You&rsquo;re the only ship in {league}, so it has no {line} this week. Once others join, the top of the league crosses it and moves up a league.</>;
  if (promote === 1) return <>The leader of your league crosses the {line} and moves up a league for the new week.</>;
  if (promote) return <>The top {promote} in your league cross the {line} and move up a league for the new week.</>;
  return <>The top of each league crosses the {line} and moves up a league for the new week.</>;
}

export function HelpSheet({ open, onClose, multipliers, promote, top, league }: {
  open: boolean; onClose: () => void; multipliers: number[]; promote: number | null; top: boolean; league: string;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="How the League works"
      actions={<GameKey tone="cream" onClick={onClose}>Got it</GameKey>}>
      <div className="du-help-sheet">
        <p>Every Lumen you earn this week, anywhere in EyeBot, flies your ship down your lane. The week
          ends Monday 00:00 Singapore time.</p>
        <p>{upLine(promote, top, league)} Nobody ever moves down. Every Monday, every ship starts again
          on 0.</p>
        <p><b>P</b> is your place in your league. <b>#</b> is your place in the whole cohort.</p>
        <p>When two ships are level, the name that comes first in the alphabet is ahead. So
          &ldquo;to pass&rdquo; can be one Lumen more than the gap.</p>
        {multipliers.length === DIVISION_NAMES.length && (
          <>
            <p>Higher leagues pay more on every Lumen:</p>
            <ol className="du-road" aria-label="What each league pays">
              {DIVISION_NAMES.map((nm, i) => (
                <li key={nm} data-tier={TIER[i]} data-state="past"><b>{nm}</b><span>{multLabel(multipliers[i])}</span></li>
              ))}
            </ol>
          </>
        )}
      </div>
    </Sheet>
  );
}
