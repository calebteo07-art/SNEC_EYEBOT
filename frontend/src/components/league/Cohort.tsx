"use client";
/* The whole cohort, as the 08-08 amendment made it: everyone ranked by this week's Lumens, a
 * "#" rank so a row never reads as a lane's place, a league chip in that league's hue, and a
 * 44px button per row that opens the student's card. The role tabs narrow this list and
 * nothing else: the duel, comms and lanes always come from the unfiltered read.
 *
 * This is the interactive list, so movement is spelled out for screen readers ("up 2 today",
 * "new this week") and the ▲ glyphs are hidden. */
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import type { LeaderboardEntry } from "@/hooks/useLeaderboard";
import { GameKey } from "@/components/game/GameKey.tsx";
import { cohortRows, cohortWindow, fmtLumens, type CohortItem, type CohortRow } from "./league.ts";
import { Face, G, leagueName, tierOf } from "./parts.tsx";

/** The movement mark: what changed since the day's first read (rank_delta). */
function Move({ e }: { e: LeaderboardEntry }) {
  const d = e.rank_delta;
  if (e.xp <= 0 || d === 0) return <span className="du-mv" data-dir="flat"><span aria-hidden="true">–</span><span className="gm-sr">{e.xp <= 0 ? "" : "same place today"}</span></span>;
  if (d === null || d === undefined) return <span className="du-mv" data-dir="new"><span aria-hidden="true">New</span><span className="gm-sr">new this week</span></span>;
  const up = d > 0;
  return (
    <span className="du-mv" data-dir={up ? "up" : "down"}>
      <span aria-hidden="true">{up ? G.rise : G.fall}{Math.abs(d)}</span>
      <span className="gm-sr">{up ? "up" : "down"} {Math.abs(d)} today</span>
    </span>
  );
}

function Row({ row, onOpen, moves }: { row: CohortRow<LeaderboardEntry>; onOpen: (e: LeaderboardEntry) => void; moves: boolean }) {
  const e = row.entry;
  return (
    <li>
      <button type="button" className="du-row" data-testid="cohort-row" data-you={e.is_you || undefined} onClick={() => onOpen(e)}>
        {row.medal
          ? <span className="du-medal" data-place={row.medal}><span className="gm-sr">Place </span>{row.medal}</span>
          : <span className="du-res__rk">{row.rank === "–" ? <><span aria-hidden="true">–</span><span className="gm-sr">No place yet</span></> : row.rank}</span>}
        <Face config={e.avatar_config} size={32} className="du-row__face" />
        {/* A long name ellipsises, as the League lock allows; the row's label still says it whole. */}
        <span className="du-row__nm" data-impeccable-ignore="text-overflow"><span>{e.name}</span>{e.is_you && <i className="du-row__you">You</i>}</span>
        <span className="du-row__lg" data-tier={tierOf(e.division)}>{leagueName(e.division)}</span>
        <span className="du-row__xp">{fmtLumens(e.xp)}<span className="gm-sr"> Lumens</span></span>
        {moves && <Move e={e} />}
      </button>
    </li>
  );
}

export function Cohort({ entries, total, counts, roles, role, onRole, onOpen, phone, loading = false, failed = false }: {
  /** The list to show: the unfiltered cohort, or one role's when a tab is on. null: reading. */
  entries: LeaderboardEntry[] | null;
  total: number | null;
  counts: Record<string, number> | null;
  roles: string[];
  role: string | null;
  onRole: (r: string | null) => void;
  onOpen: (e: LeaderboardEntry) => void;
  phone: boolean;
  loading?: boolean;
  /** A role view that failed to load: say so, never show the unfiltered list under its tab. */
  failed?: boolean;
}) {
  const [all, setAll] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const filtered = role !== null;
  // A role view numbers from 1, but the server's rank_delta is against the cohort-wide snapshot,
  // so on a filtered row it would show a climb that never happened. Movement shows on All only.
  const rows = entries ? cohortRows(entries, { filtered }) : [];
  // The phone shows the top 3, a fold, my row and two either side, then "Show all".
  const items: CohortItem<LeaderboardEntry>[] = phone && !filtered && !all
    ? cohortWindow(rows)
    : rows.map((row) => ({ kind: "row", row }));
  const shown = items.filter((it) => it.kind === "row").length;

  // On a laptop the list scrolls inside its card and opens on my row.
  const opened = useRef(false);
  useLayoutEffect(() => {
    const res = list.current;
    if (phone || opened.current || !res) return;
    const mine = res.querySelector<HTMLElement>("[data-you]");
    if (!mine) return;
    opened.current = true;
    res.scrollTop = mine.offsetTop - res.clientHeight / 2;
  });

  const tabs: Array<{ id: string | null; label: string; n: number | null }> = [
    { id: null, label: "All", n: total },
    ...roles.map((r) => ({ id: r, label: r, n: counts?.[r] ?? null })),
  ];
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  // WAI-ARIA tabs: arrows, Home and End move along the row and select (the craft Tabs' keys).
  const move = (ev: KeyboardEvent, i: number) => {
    const last = tabs.length - 1;
    const next = ev.key === "ArrowRight" ? (i === last ? 0 : i + 1)
      : ev.key === "ArrowLeft" ? (i === 0 ? last : i - 1)
      : ev.key === "Home" ? 0 : ev.key === "End" ? last : -1;
    if (next < 0) return;
    ev.preventDefault();
    onRole(tabs[next].id);
    tabRefs.current[next]?.focus();
  };

  return (
    <section className="du-cohort" aria-label={`Whole cohort${role ? `, ${role} only` : ""}`} data-testid="league-cohort">
      <div className="du-cohort__head">
        <h2>Whole cohort</h2>
        <span>{role ? `${role} · this week` : "This week"}</span>
      </div>
      <div className="du-tabs" role="tablist" aria-label="Filter by role">
        {tabs.map((t, i) => (
          <button key={t.label} ref={(el) => { tabRefs.current[i] = el; }} type="button" role="tab" data-testid="cohort-tab"
            aria-selected={role === t.id} tabIndex={role === t.id ? 0 : -1}
            onClick={() => onRole(t.id)} onKeyDown={(ev) => move(ev, i)}>
            {/* The name is the visible "OA 7" plus " students", so speech input can say what it sees. */}
            {t.label}{t.n !== null && <>{" "}<span>{t.n}</span><span className="gm-sr">{t.n === 1 ? " student" : " students"}</span></>}
          </button>
        ))}
      </div>
      {failed ? (
        <p className="du-cohort__wait">That list didn’t load. All still shows everyone.</p>
      ) : loading || !entries ? (
        <p className="du-cohort__wait">Reading the results…</p>
      ) : rows.length === 0 ? (
        <p className="du-cohort__wait">{role ? `No ${role} students on the board this week.` : "Nobody is on the board yet."}</p>
      ) : (
        <ol ref={list} className="du-res">
          {items.map((it, k) => it.kind === "row"
            ? <Row key={`${it.row.entry.rank}-${it.row.entry.name}`} row={it.row} onOpen={onOpen} moves={!filtered} />
            : <li key={`fold-${k}`} className="du-res__fold" aria-hidden="true">· · ·</li>)}
        </ol>
      )}
      {!loading && entries && shown < rows.length && (
        <GameKey tone="cream" className="du-res__all" data-testid="cohort-all" onClick={() => setAll(true)}>
          Show all {rows.length}
        </GameKey>
      )}
    </section>
  );
}
