"use client";
/* The Monday ceremony's gate. The shell mounts this on every route; the ceremony itself
 * (components/league/Ceremony.tsx: the lane renderer, the result card and the League's
 * stylesheet) is a chunk fetched only when the server holds a result to play, which is once a
 * week. Home used to load all of it on every visit.
 *
 * import() resolves once the chunk's script and its stylesheet have both loaded, so the dialog
 * is never drawn bare (tests/route_styles_assert.mjs watches that moment). If the fetch fails,
 * on a train with no signal, nothing is drawn and nothing is sealed: the result is still the
 * server's to show on the next visit. */
import { useEffect, useState, type ComponentType } from "react";
import { useLeagueResult, type LeagueResult } from "@/hooks/useLeaderboard";

type Show = ComponentType<{ result: LeagueResult }>;

/** Mounted by AppShell on /homepage and /leaderboard. */
export function LeagueCeremony({ enabled }: { enabled: boolean }) {
  const { data } = useLeagueResult(enabled);
  const [Show, setShow] = useState<Show | null>(null);
  const waiting = enabled && !!data;
  useEffect(() => {
    if (!waiting) return;
    let live = true;
    import("@/components/league/Ceremony.tsx").then((m) => { if (live) setShow(() => m.CeremonyShow); }, () => {});
    return () => { live = false; };
  }, [waiting]);
  if (!enabled || !data || !Show) return null;
  return <Show key={data.week_start} result={data} />;
}
