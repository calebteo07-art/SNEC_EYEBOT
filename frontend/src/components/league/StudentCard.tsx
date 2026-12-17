"use client";
/* A student's card: a fighter card, opened from a cohort row or the rival's half of the duel.
 * Their pilot on a ring in a magenta panel, their place in their own league, who they are and
 * three numbers. "61 to pass Marcus Tay" shows only for a student ahead of me in my own league,
 * where passing them is something I can do this week. On a phone it docks as a bottom sheet. */
import { useRef } from "react";
import type { LeaderboardEntry } from "@/hooks/useLeaderboard";
import { Sheet } from "@/components/craft/Sheet.tsx";
import { GameKey } from "@/components/game/GameKey.tsx";
import { fmtLumens } from "./league.ts";
import { G, Pilot, leagueName, tierOf } from "./parts.tsx";

export interface CardTarget {
  entry: LeaderboardEntry;
  /** Their place in their own league (P), when they race in mine; else null. */
  place: number | null;
  /** Lumens for me to pass them, when they are ahead of me in my league; else null. */
  gap: number | null;
  /** Their name as Iris says it ("the student in 5th" for a shared name). */
  called: string;
}

const moveText = (e: LeaderboardEntry) => (e.xp <= 0 || e.rank_delta === 0 ? "–"
  : e.rank_delta === null || e.rank_delta === undefined ? "New"
  : e.rank_delta > 0 ? <>{G.rise}{e.rank_delta}</> : <>{G.fall}{-e.rank_delta}</>);
const moveSpoken = (e: LeaderboardEntry) => (e.xp <= 0 ? "No movement" : e.rank_delta === 0 ? "Same place"
  : e.rank_delta === null || e.rank_delta === undefined ? "New this week"
  : e.rank_delta > 0 ? `Up ${e.rank_delta}` : `Down ${-e.rank_delta}`);

export function StudentCard({ target, onClose }: { target: CardTarget | null; onClose: () => void }) {
  // The sheet closes with a short fade after `target` clears, so it keeps drawing the last one.
  const last = useRef<CardTarget | null>(null);
  if (target) last.current = target;
  const t = target ?? last.current;
  const e = t?.entry;
  const league = e ? leagueName(e.division) : "";
  return (
    <Sheet open={!!target} onClose={onClose} title={e?.name ?? "Student"} variant="sheet"
      actions={<GameKey tone="cream" onClick={onClose}>Close</GameKey>}>
      {e && t && (
        <div className="du-sheet" data-testid="student-card" data-tier={tierOf(e.division)}>
          <div className="du-sheet__stage" aria-hidden="true">
            <i className="du-half" data-side="them" />
            <i className="du-lines" />
            <Pilot config={e.avatar_config} side="them" />
            <span className="du-sheet__slot">{t.place ? `P${t.place}` : "Grid"} · {league}</span>
          </div>
          <p className="du-sheet__meta">
            <span className="du-row__lg" data-tier={tierOf(e.division)}>{league}</span>
            <span>{[e.role, `Level ${e.level}`, `${e.streak_days}-day streak`].filter(Boolean).join(" · ")}</span>
          </p>
          <div className="du-sheet__stats">
            <span><b>{fmtLumens(e.xp)}</b>Lumens this week</span>
            <span><b>{e.xp > 0 ? `#${e.rank}` : "–"}</b>overall</span>
            <span><b aria-hidden="true">{moveText(e)}</b><span className="gm-sr">{moveSpoken(e)} </span>today</span>
          </div>
          {t.gap !== null && <p className="du-sheet__gap"><b>{fmtLumens(t.gap)}</b> to pass {t.called}</p>}
        </div>
      )}
    </Sheet>
  );
}
