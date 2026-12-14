"use client";
/* The League, as the shield of the student's division. The five shields are the existing
 * tier art; each division's light maps to the shield of the same colour. An unknown standing
 * (a failed read) shows no rank, no pool and no gap: it is still a door to the League. */
import Link from "next/link";
import type { LeagueStanding } from "@/hooks/useHome";
import { cue } from "@/lib/feedback.ts";

const SHIELD: Record<string, string> = {
  Ember: "bronze", Volt: "silver", Solar: "gold", Nova: "diamond", Prism: "platinum",
};

/** The line under the standing. Only a real climb is promised: the top division has no
 *  promotion, and a rank already inside the zone has nothing left to chase. */
function chase(l: LeagueStanding): string | null {
  if (l.promote_count <= 0) return "Top division: hold your rank";
  if (l.rank <= l.promote_count) return "You’re in the promotion zone";
  if (l.xp_to_promotion > 0) return `${l.xp_to_promotion.toLocaleString("en-SG")} Lumens to promotion`;
  return null;
}

export function LeagueShield({ league }: { league: LeagueStanding | null }) {
  const gap = league ? chase(league) : null;
  const art = league ? SHIELD[league.division_name] ?? "silver" : "silver";
  return (
    <div className="hl-obj hl-league" data-state={league ? "known" : "unknown"}>
      <Link
        href="/leaderboard"
        className="hl-obj__btn"
        data-testid="league-shield"
        data-state={league ? "known" : "unknown"}
        onClick={() => cue("tap")}
      >
        <span className="hl-obj__art hl-obj__art--float">
          <img src={`/brand/tiers/${art}.webp`} alt="" width={132} height={132} />
        </span>
        <span className="hl-obj__plate">
          {league ? (
            <>
              <b>{league.division_name}<span className="hl-league__word"> League</span></b>
              <small>
                <span className="gm-sr">Rank </span>#{league.rank} of {league.pool_size}
              </small>
              {gap ? <small className="hl-obj__gap">{gap}</small> : null}
            </>
          ) : (
            <>
              <b>The League</b>
              <small>See where you stand</small>
            </>
          )}
        </span>
      </Link>
    </div>
  );
}
