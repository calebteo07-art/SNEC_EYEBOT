"use client";
/* Beside the panel: my league card. The league's own hue lives here (its badge, the "League"
 * label and the road), never on the player: P1 is always the player blue. The second line is
 * the chase's `sub`, the one thing to do next, and on a laptop the gold key follows it. */
import type { ReactNode } from "react";
import { DIVISION_NAMES, multLabel } from "./league.ts";
import { TIER } from "./parts.tsx";

export interface Standing {
  /** "6th of 9 in Volt · #8 of 16 overall", as its three parts. */
  kind: "placed" | "grid" | "monday";
  place: string;   // "6th" · "On the grid" · "9"
  pool: number;
  league: string;
  scored: number;
  cohortRank: number;
  cohort: number;
}

function RankLine({ s }: { s: Standing }) {
  if (s.kind === "monday") return <p className="du-mission__rank"><b>{s.place}</b> ships in {s.league} · everyone on 0</p>;
  if (s.kind === "grid") return <p className="du-mission__rank"><b>{s.place}</b> · {s.scored} of {s.pool} have scored</p>;
  return (
    <p className="du-mission__rank">
      <b>{s.place}</b> of {s.pool} in {s.league} · #{s.cohortRank}<span className="du-of"> of {s.cohort}</span> overall
    </p>
  );
}

export function LeagueCard({ division, league, mult, multipliers, standing, sub, calls, keyEl, onHelp, loading = false }: {
  division: number; league: string; mult: number | null; multipliers: number[];
  standing: Standing | null; sub: string | null; calls?: ReactNode; keyEl?: ReactNode; onHelp: () => void; loading?: boolean;
}) {
  const tier = TIER[division - 1];
  return (
    <section className="du-mission" aria-label="Your league" data-testid="league-card">
      <div className="du-mission__head">
        <span className="du-badge" aria-hidden="true" data-tier={loading ? undefined : tier}>{loading ? "" : league[0]}</span>
        <h2>{loading ? "The" : league} <span data-tier={loading ? undefined : tier}>League</span></h2>
        {!loading && mult !== null && <span className="du-mult">{multLabel(mult)}<small>Lumens</small></span>}
        <button type="button" className="du-help" aria-label="How the League works" data-testid="league-help" onClick={onHelp}>?</button>
      </div>
      {!loading && standing && <RankLine s={standing} />}
      {!loading && sub ? <p className="du-mission__then">{sub}</p> : null}
      <ol className="du-road" aria-label="The five leagues" data-testid="league-road">
        {DIVISION_NAMES.map((nm, i) => {
          const st = loading ? "locked" : i < division - 1 ? "past" : i === division - 1 ? "now" : i === division ? "next" : "locked";
          const m = multipliers[i];
          return (
            <li key={nm} data-tier={TIER[i]} data-state={st} aria-current={st === "now" ? "true" : undefined}>
              <b>{nm}</b>
              {!loading && typeof m === "number" && <span>{multLabel(m)}</span>}
              {st === "now" && <i aria-hidden="true">You</i>}
              {st === "next" && <i aria-hidden="true">Next</i>}
              <span className="gm-sr">{st === "now" ? ", your league" : st === "next" ? ", next" : st === "locked" ? ", locked" : ", passed"}</span>
            </li>
          );
        })}
      </ol>
      {calls}
      {keyEl}
    </section>
  );
}
