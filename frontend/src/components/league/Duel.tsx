"use client";
/* 1 · The duel: me against my rival, as a fighting game's split screen. My half is the player
 * blue on the left, my rival's magenta on the right, in every league. Everything here is drawn
 * and hidden from screen readers except one line (duelLabel), the clock and the rival's half,
 * which is a button that opens their card: the one tap a student reaches for first. */
import type { CSSProperties, ReactNode } from "react";
import type { LeaderboardEntry } from "@/hooks/useLeaderboard";
import { chipLabel, duelLabel, fmtLumens, nameIn, type Chase, type Ship } from "./league.ts";
import { G, Halves, Pilot } from "./parts.tsx";

type Entry = Ship<LeaderboardEntry>;

function Bar({ side, name, tag, xp, v }: { side: "you" | "them"; name: string; tag: string; xp: ReactNode; v: number }) {
  return (
    <div className="du-bar" data-side={side} aria-hidden="true">
      <p className="du-bar__who"><b>{name}</b><span>{tag}</span></p>
      <span className="du-bar__track"><i style={{ "--v": v.toFixed(3) } as CSSProperties} /></span>
      <span className="du-bar__xp">{xp}</span>
    </div>
  );
}

/* A white readout plate with an ink lip, set on the duel's art. Impeccable's nested-cards rule
   reads it as a card inside the panel; it is a HUD plate, so that one rule is waived on it. */
export function Clock({ face, spoken }: { face: string | null; spoken: string | null }) {
  return (
    <p className="du-clock" role="timer" data-testid="league-clock" data-impeccable-ignore="nested-cards"
      aria-label={spoken ? `The week ends in ${spoken}, Monday midnight Singapore time` : "The week ends Monday midnight Singapore time"}>
      <b>{face ?? "–"}</b>
      <span>Ends Mon<span className="du-clock__sgt"> 00:00 SGT</span></span>
    </p>
  );
}

const Corners = () => (
  <>{["tl", "tr", "bl", "br"].map((c) => <i key={c} className="du-corner" data-c={c} aria-hidden="true" />)}</>
);
const VS = () => <p className="du-vs" aria-hidden="true"><span>V</span><span>S</span></p>;

/** The stage while the board loads: the player blue, the clock's frame, nothing that claims
 *  a number, a rival or a place. */
export function DuelLoading({ clock }: { clock: ReactNode }) {
  return (
    <div className="du-duel" data-loading="" data-testid="league-duel">
      <Halves />
      <Corners />
      <div className="du-hud">
        <Bar side="you" name={" "} tag="" xp="–" v={0} />
        {clock}
        <Bar side="them" name={" "} tag="" xp="–" v={0} />
      </div>
      <VS />
    </div>
  );
}

export function Duel({ me, ch, ships, clock, onRival }: {
  me: Entry; ch: Chase<LeaderboardEntry>; ships: Entry[]; clock: ReactNode; onRival: (s: Entry) => void;
}) {
  const rival = ch.rival;
  // The bars are scaled to my league's leader, so a full bar means "leading".
  const scale = Math.max(ships[0]?.xp ?? 0, 1);
  const rivalTag = rival ? `P${rival.lane} · ${ch.kind === "hold" ? "Behind" : rival.lane === 1 ? "Leader" : "Target"}` : "P1 · Open";
  const chip = chipLabel(ch);
  return (
    <div className="du-duel" data-kind={ch.kind} data-testid="league-duel">
      <p className="gm-sr">{duelLabel(me, ch, ships)}</p>
      <Halves />
      <Pilot config={me.avatar_config} side="you" />
      {rival
        ? <Pilot config={rival.avatar_config} side="them" />
        : <Pilot config={{ portrait: "outfit/bowtie" }} side="them" open />}
      <Corners />
      <div className="du-hud">
        <Bar side="you" name={me.name} tag={`${me.xp > 0 ? `P${me.lane}` : "Grid"} · You`} v={me.xp / scale}
          xp={<>{fmtLumens(me.xp)}<small> this week</small></>} />
        {clock}
        <Bar side="them" name={rival ? nameIn(rival, ships) : "Anyone"} tag={rivalTag} v={rival ? rival.xp / scale : 0}
          xp={rival ? fmtLumens(rival.xp) : "0"} />
      </div>
      <VS />
      {chip && (
        <p className="du-gap" data-kind={ch.kind === "hold" ? "hold" : undefined} data-threat={ch.threat || undefined}
          data-testid="league-chip" aria-hidden="true">
          {ch.kind === "hold" && (ch.threat ? G.alert : G.shield)}
          {chip.num === null ? <b>{chip.word}</b> : <><b>{chip.num}</b><span>{chip.word}</span></>}
        </p>
      )}
      {rival && (
        <button type="button" className="du-duel__them" data-testid="league-rival"
          aria-label={`${nameIn(rival, ships)}'s card`} onClick={() => onRival(rival)} />
      )}
    </div>
  );
}
