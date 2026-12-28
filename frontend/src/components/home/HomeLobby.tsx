"use client";
/* Home: a game lobby (docs/design-locks.md, "Home, Game lobby", locked 2026-12-14).
 *
 * The screen is Iris's room. She stands in it with today's greeting, the Daily chest and the
 * League shield on the floor beside her; the quest board is the hero and every action starts
 * from it (a quest's own key, or Free play under it). The streak week and the badges sit
 * quieter. The level, Lumens and streak numbers live in the HUD, which the game shell owns.
 *
 * Kept, each with a test: an unknown is never a zero (a failed read fails its own section
 * only), the post-session toast and confetti fire once from the sessionStorage flag, and the
 * greeting engine still picks the line (context first, day-of-year rotation second). */
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/screens/AuthContext";
import { useHome } from "@/hooks/useHome";
import { useProgress } from "@/hooks/useProgress";
import { pickGreeting, type GreetingCtx, type Track } from "@/aurora/lib/greeting";
import { firstNameOf } from "@/aurora/lib/displayName";
import { DAILY_XP_GOAL, XP_PER_LEVEL } from "@/lib/legacy/gamification";
import { confetti } from "@/fx/confetti";
import { toast } from "@/components/craft/Toast.tsx";
import { motionOk, tokenColours } from "@/components/game/motion.ts";
import { useOffline } from "@/components/lost/SignalLost.tsx";
import { BadgesPlate } from "./BadgesPlate.tsx";
import { Chest } from "./Chest.tsx";
import { FreePlay } from "./FreePlay.tsx";
import { LeagueShield } from "./LeagueShield.tsx";
import { QuestBoard } from "./QuestBoard.tsx";
import { Stage, type Mood } from "./Stage.tsx";
import { WeekPlate } from "./WeekPlate.tsx";
import { primaryQuest } from "./quests.ts";

function dayOfYear(): number {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  return Math.floor((now.getTime() - start.getTime()) / 86_400_000);
}

export function HomeLobby() {
  const { user } = useAuth();
  const { data: progress, isError: progressFailed } = useProgress();
  const { data: home, isError: homeFailed } = useHome();
  const progressUnknown = progressFailed && !progress;
  const homeLoading = !home && !homeFailed;
  const quests = home?.quests ?? null;

  // The one-shot "session complete" toast: a flashcard deck or station sets the flag on its
  // way back here. Read once, cleared at once, so a reload cannot replay it.
  useEffect(() => {
    if (sessionStorage.getItem("eyebot_session_complete") !== "1") return;
    sessionStorage.removeItem("eyebot_session_complete");
    let earnedXp = 0;
    let cardsReviewed = 0;
    try {
      const s = JSON.parse(sessionStorage.getItem("eyebot_session") || "");
      earnedXp = Number(s.earnedXp) || 0;
      cardsReviewed = Number(s.cardsReviewed) || 0;
    } catch {
      /* no session summary: the plain toast still fires */
    }
    toast(earnedXp > 0 ? `Session complete: +${earnedXp} Lumens` : "Session complete", {
      tone: "success",
      body: cardsReviewed > 0
        ? `${cardsReviewed} card${cardsReviewed === 1 ? "" : "s"} reviewed. Added to your running total.`
        : undefined,
    });
    if (!motionOk()) return;
    const t = setTimeout(() => {
      confetti({
        particleCount: 130, spread: 90, startVelocity: 45, origin: { y: 0.32 },
        colors: tokenColours(["--ct-brand-400", "--ct-success-500", "--ct-lumen-500", "--ct-danger-500", "--ct-white"]),
      });
    }, 220);
    return () => clearTimeout(t);
  }, []);

  // Iris: a wave on arrival, a cheer when a claim lands, a groove once every quest is in.
  const [mood, setMood] = useState<Mood>("wave");
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const react = useCallback((m: Mood, ms: number) => {
    setMood(m);
    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(() => setMood("idle"), ms);
  }, []);
  useEffect(() => {
    react("wave", 2600);
    return () => {
      if (settle.current) clearTimeout(settle.current);
    };
  }, [react]);
  const allClaimed = Boolean(quests?.length) && quests!.every((q) => q.claimed);
  // Her idle pose has its thumb up, so while the quests or the signal are down she keeps waving.
  const offline = useOffline();
  const questsDown = !homeLoading && !quests;
  const shownMood: Mood = mood !== "idle" ? mood : questsDown || offline ? "wave" : allClaimed ? "groove" : mood;

  const firstName = firstNameOf(user?.fullName);
  const track = (user?.studentRole as Track) || "OA";
  const detail = progress?.streak_detail;
  const xpToNext = XP_PER_LEVEL - ((progress?.xp ?? 0) % XP_PER_LEVEL);
  const todayIdx = detail?.week.findIndex((d) => d.state === "today") ?? -1;
  const ctx: GreetingCtx = {
    firstName, track, hour: new Date().getHours(), streak: detail?.current ?? 0,
    doneToday: detail?.done_today ?? false,
    missedYesterday: todayIdx > 0 && detail?.week[todayIdx - 1]?.state === "missed",
    xpToNext, goalMet: (progress?.xp_today ?? 0) >= (progress?.daily_goal ?? DAILY_XP_GOAL),
    bestStreak: detail?.best ?? 0,
  };
  const hello = pickGreeting(ctx, dayOfYear());
  // Neither is a time to nag. The title carries it alone: phones have no room for the line below.
  const greeting = offline
    ? { ...hello, title: "No signal. Saved work is safe.", emphasis: "Saved work is safe.", sub: "Hold on till it’s back." }
    : questsDown
      ? { ...hello, title: "Not your fault. Reload!", emphasis: "Reload!", sub: "Your quests didn’t load. Nothing is lost." }
      : hello;

  return (
    <div className="hl" data-testid="home-root">
      <h1 className="gm-sr">Home</h1>
      <Stage
        greeting={greeting}
        mood={shownMood}
        left={<Chest chest={home?.chest ?? null} loading={homeLoading} />}
        right={<LeagueShield league={home?.league ?? null} />}
      />
      {/* The console: everything you can do, docked beside the room. */}
      <div className="hl-side gm-dark">
        <QuestBoard quests={quests} loading={homeLoading} onClaimed={() => react("cheer", 2400)} />
        <FreePlay primary={!homeLoading && primaryQuest(quests) === null} />
        <div className="hl-plates">
          <WeekPlate detail={detail} failed={progressUnknown} />
          <BadgesPlate lumens={progress?.coins_earned} failed={progressUnknown} />
        </div>
      </div>
    </div>
  );
}
