"use client";
/* The Monday ceremony (Starlane Duel lock, "The result"): last week's race replayed on the same
 * lane renderer, then a result card that leads with my finish. It replaces the old LeagueResult
 * on the same two routes, with the same show-once rule: the server seals it, and "To the grid"
 * (or Esc) burns it.
 *
 * Promoted or placed, with the field: the replay first (about 3 s), then the card. Everyone else
 * gets the card first, with "Watch the replay". No field from the server means no replay. Under
 * reduced motion the card shows at once. One native <dialog> plays both, so the focus trap and
 * the inert page behind come from the platform.
 *
 * This file is a chunk of its own: components/game/CeremonyGate.tsx asks the server for the
 * result and imports this only when there is one. It is drawn over Home, whose route does not
 * load the League's stylesheet, so it imports that itself and the two arrive together. Nothing
 * else may import this file (tests/route_styles_logic.mjs). */
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/screens/AuthContext";
import { useAvatar } from "@/hooks/useAvatar";
import { useLeaderboard, useMarkResultSeen, type LeagueResult } from "@/hooks/useLeaderboard";
import { GameKey } from "@/components/game/GameKey.tsx";
import { motionOk } from "@/components/game/motion.ts";
import { playSound } from "@/lib/sound.ts";
import {
  DIVISION_NAMES, fieldShips, finishCall, fmtLumens, lanePosition, laneWindow, leagueRound, multLabel,
  nextDivisionName, ord, resultStamp, zoneOf,
} from "./league.ts";
import { Comms, IrisLine } from "./Comms.tsx";
import { Lanes } from "./Lanes.tsx";
import { G, Pilot, TIER, useFit } from "./parts.tsx";
import "@/styles/league.css";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-12-07" → "7 Dec". The week key is an SGT calendar date, so it is read as a date. */
const weekOf = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : null;
};
const divisionOf = (name: string) => {
  const i = DIVISION_NAMES.findIndex((n) => n.toLowerCase() === name?.toLowerCase());
  return i < 0 ? 1 : i + 1;
};

const REPLAY_MS = 3400;

/** One result, played once. The gate keys it by the week. */
export function CeremonyShow({ result }: { result: LeagueResult }) {
  const ref = useRef<HTMLDialogElement>(null);
  const primary = useRef<HTMLElement>(null);
  const skip = useRef<HTMLElement>(null);
  const seen = useMarkResultSeen();
  const board = useLeaderboard();
  const avatar = useAvatar();
  const { user } = useAuth();
  const fit = useFit();

  const field = result.field?.length ? result.field : null;
  const top3 = result.outcome === "promoted" || result.outcome === "placed";
  const [mode, setMode] = useState<"replay" | "card">(() => (field && top3 && motionOk() ? "replay" : "card"));
  const [done, setDone] = useState(false);
  const [rest, setRest] = useState(false);

  const from = divisionOf(result.from_division_name);
  const fromName = DIVISION_NAMES[from - 1];
  const toName = result.outcome === "promoted" ? DIVISION_NAMES[divisionOf(result.to_division_name) - 1] : fromName;
  const next = nextDivisionName(from);
  const ladder = board.data?.division_multipliers ?? [];
  const pays = typeof ladder[divisionOf(toName) - 1] === "number" ? multLabel(ladder[divisionOf(toName) - 1]) : null;

  const ships = field ? fieldShips(field) : [];
  const me = ships.find((s) => s.is_you) ?? null;
  const promote = ships.filter((s) => s.outcome === "promoted").length;
  const topLeague = next === null;
  const round = leagueRound(ladder[from - 1] ?? 1);
  const zone = topLeague ? 0 : zoneOf(ships, promote);
  const scale = field ? lanePosition(ships, { zone, promote, round, top: topLeague }) : null;
  const items = laneWindow(ships, { me, rival: null, max: fit.low ? 5 : fit.phone ? 7 : 9 });

  const name = me?.name ?? user?.fullName ?? "You";
  // The league's size at the close, from the server. Never the field's length: the field leaves
  // out everyone who hid since, so it would read "7th of 6".
  const rank = result.rank_final && result.rank_final > 0 ? result.rank_final : null;
  const pool = result.pool_final && rank && result.pool_final >= rank ? result.pool_final : null;
  const place = rank ? ord(rank) : null;
  const stamp = resultStamp(result.outcome, result.rank_final);
  const config = (me?.avatar_config as Parameters<typeof Pilot>[0]["config"]) ?? avatar.data?.config ?? null;

  // Open once; the dialog stays open while the mode changes.
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  // The replay runs on its own and hands over to the card. The warp cue sounds as the top three
  // cross the line (they fly first), and again when a promotion card lands.
  useEffect(() => {
    if (mode !== "replay" || !motionOk()) return;
    const cross = promote > 0 ? setTimeout(() => playSound("warp"), 900) : null;
    const hand = setTimeout(() => setMode("card"), REPLAY_MS);
    return () => { if (cross) clearTimeout(cross); clearTimeout(hand); };
  }, [mode, promote]);
  // The pressed key unmounts as the mode changes, so focus goes where the new mode starts: Skip
  // on the replay, the gold key on the card.
  useEffect(() => {
    if (mode === "replay") skip.current?.focus();
  }, [mode]);
  const warped = useRef(false);
  useEffect(() => {
    if (mode !== "card") return;
    primary.current?.focus();
    if (result.outcome === "promoted" && !warped.current) {
      warped.current = true;
      playSound("warp");
    }
  }, [mode, result.outcome]);
  // The gold key's shine is a loop, and every loop stops after 10 s.
  useEffect(() => {
    const t = setTimeout(() => setRest(true), 10_000);
    return () => clearTimeout(t);
  }, []);

  const burn = () => {
    if (done) return;
    setDone(true);
    seen.mutate(result.week_start);
    ref.current?.close();
  };

  if (done) return null;

  const replay = mode === "replay";
  const tier = TIER[divisionOf(toName) - 1];
  const week = weekOf(result.week_start);
  // A promotion names the old league in its Volt → Solar chips just below, so the line skips it.
  const where = result.outcome === "promoted" ? "" : ` in ${fromName}`;
  const finish = place && pool ? `${place} of ${pool}${where}` : place ? `${place}${where}` : fromName;
  // This week's rule for the league I am still in, off this week's board: last week's count of
  // visible promotions shrinks when one of them hides, and "the top 1" is not English.
  const now = board.data && board.data.division === from ? board.data.promote_count : 0;
  const ahead = !next || now <= 0 ? "" : now === 1 ? `, and the leader warps up to ${next}` : `, and the top ${now} warp up to ${next}`;
  return (
    <dialog
      ref={ref}
      className={`gm-layer du-cer ${replay ? "du-replay" : "du-result"}`}
      data-impeccable-ignore="ai-color-palette"
      data-testid={replay ? "league-replay" : "league-result"}
      data-kind={replay ? undefined : result.outcome === "promoted" ? "up" : result.outcome === "placed" ? "placed" : "held"}
      data-tier={replay ? undefined : tier}
      data-run={replay || undefined}
      data-rest={rest || undefined}
      aria-label={replay ? "Last week's race, replayed" : `Last week's result: ${stamp}`}
      onCancel={(e) => {
        // Esc on the replay skips to the card; Esc on the card is "To the grid".
        if (replay) { e.preventDefault(); setMode("card"); return; }
        e.preventDefault();
        burn();
      }}
    >
      {replay ? (
        <>
          <div className="du-replay__top">
            <p className="du-replay__eyebrow"><i>Replay</i>Last week · {fromName}</p>
            <GameKey ref={skip} tone="cream" className="du-replay__skip" data-testid="replay-skip" onClick={() => setMode("card")}>
              {G.skip}Skip
            </GameKey>
          </div>
          <section className="du-panel du-panel--replay" aria-label={`${fromName} league race, last week`}>
            <Comms tag="Final" testid="league-replay-comms"><IrisLine line={finishCall(field ?? [], fromName, next)} /></Comms>
            <Lanes ships={ships} items={items} scale={scale} me={me} rival={null} zone={zone} promote={promote}
              top={topLeague} league={fromName} next={next} replay place={(s) => s.rank_final} />
          </section>
        </>
      ) : (
        <>
          <p className="du-result__eyebrow">{week ? `Week of ${week} · ` : ""}{fromName}</p>
          <div className="du-result__stage" aria-hidden="true">
            <i className="du-result__burst" />
            <Pilot config={config} side="you" />
          </div>
          <p className="du-result__stamp">{stamp}</p>
          <p className="du-result__line"><b>{name}</b> · {finish} · {fmtLumens(result.xp_final)} Lumens</p>
          {result.outcome === "promoted" && (
            <p className="du-result__move">
              <span data-tier={TIER[from - 1]}>{fromName}</span>
              {G.to}<span className="gm-sr">to</span>
              <span data-tier={tier}>{toName}</span>
            </p>
          )}
          <p className="du-result__next">
            {result.outcome === "promoted"
              ? `${pays ? `${toName} pays ${pays} on every Lumen. ` : ""}The new week has already started.`
              : `A new week began Monday 00:00. Every ship is back on 0${ahead}.`}
          </p>
          <div className="du-result__keys">
            <GameKey ref={primary} tone="gold" size="lg" onClick={burn}>To the grid</GameKey>
            {field && !top3 && <GameKey tone="cream" onClick={() => setMode("replay")}>{G.play}Watch the replay</GameKey>}
          </div>
        </>
      )}
    </dialog>
  );
}
