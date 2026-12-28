"use client";
/* The HUD: the game bar every migrated screen shares (Full arcade amendment and the Home
 * lock, docs/design-locks.md 2026-12-14). Left to right: the profile button (the student's
 * Eyecon in a gold ring, the level on its chip, the rank and the XP bar: the ONE level
 * readout), live clocks (a Lumens boost, a streak at risk, or the lost signal in the streak's
 * place), the Lumens counter that the coin flight lands in, and the streak flame (the ONE
 * streak numeral).
 *
 * Kept rules, each with a test:
 *  - an unknown is never a zero: until /api/progress answers there is no level, no Lumens and
 *    no streak on screen, and a failed read says so in words;
 *  - the clocks tick under reduced motion (they are information, not decoration), never read
 *    Date.now() during render, and stay silent while `done_today` is unknown. */
import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { useAuth } from "@/screens/AuthContext";
import { useAvatar } from "@/hooks/useAvatar";
import { useHome } from "@/hooks/useHome";
import { useProgress } from "@/hooks/useProgress";
import { Eyecon } from "@/aurora/avatar/Eyecon";
import { boostRemaining, formatCountdown, streakRisk } from "@/aurora/lib/hud";
import { leaveGuard } from "@/aurora/lib/leaveGuard";
import { XP_PER_LEVEL } from "@/lib/legacy/gamification";
import { rankForLevel } from "@/lib/rank";
import { cue } from "@/lib/feedback.ts";
import { SignalPill, useOffline } from "@/components/lost/SignalLost.tsx";
import { AccountSheet } from "./AccountSheet.tsx";
import { PoolSwitch } from "./PoolSwitch.tsx";
import { StreakSheet } from "./StreakSheet.tsx";
import { useCountTo } from "./useCountTo.ts";

const fmt = (n: number) => n.toLocaleString("en-SG");

export function Hud() {
  const { user } = useAuth();
  const { data: avatar } = useAvatar();
  const { data: progress, isError, isPending } = useProgress();
  const { data: home } = useHome();
  const [sheet, setSheet] = useState<"account" | "streak" | null>(null);

  const known = Boolean(progress);
  const failed = isError && !progress;
  const level = progress?.level ?? null;
  const rank = level === null ? null : rankForLevel(level).title;
  const xpInLevel = progress ? progress.xp % XP_PER_LEVEL : 0;
  const detail = progress?.streak_detail;
  const streak = detail?.current ?? progress?.streak ?? null;
  const lumens = useCountTo(progress?.coins_earned ?? null);

  const boost = home?.boost && home.boost.multiplier > 1 ? home.boost : null;
  const [now, setNow] = useState<number | null>(null);
  const risk = streakRisk(detail?.done_today, now ?? 0);
  const ticking = Boolean(boost) || risk.atRisk;
  useEffect(() => {
    if (!ticking) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [ticking]);

  // The plate goes behind the HUD only once the page has scrolled, so content never slides
  // under bare pills while every screen keeps its look at the top.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const read = () => setScrolled(window.scrollY > 0);
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, []);

  const staff = user?.role === "trainer" || user?.role === "admin";
  const offline = useOffline();
  const open = (which: "account" | "streak") => {
    cue("tap");
    setSheet(which);
  };

  return (
    <header className="gm-hud" data-testid="hud" data-scrolled={scrolled || undefined}>
      <button
        type="button"
        className="gm-me"
        data-testid="hud-profile"
        aria-haspopup="dialog"
        onClick={() => open("account")}
      >
        {/* The name a screen reader hears is this content in order, so it can never drift
            from what is on screen: "Your profile. Level 7 Practitioner, 240 of 500 Lumens…". */}
        <span className="gm-me__portrait" aria-hidden="true"><Eyecon config={avatar?.config} size={46} /></span>
        <span className="gm-sr">Your profile. {level !== null ? "Level " : ""}</span>
        <span className="gm-me__lvl" data-testid="hud-level" aria-hidden={level === null}>{level ?? "?"}</span>
        <span className="gm-me__who">
          <span className="gm-me__rank" data-testid="hud-rank">
            {rank ?? (failed ? <><span className="gm-sr">Progress: </span>Unavailable</> : "Loading")}
          </span>
          {known && level !== null ? (
            <span className="gm-sr">, {xpInLevel} of {XP_PER_LEVEL} Lumens to level {level + 1}</span>
          ) : null}
          <span className="gm-bar" aria-hidden="true">
            <span className="gm-bar__fill" aria-hidden="true" style={{ "--gm-fill": known ? xpInLevel / XP_PER_LEVEL : 0 } as CSSProperties} />
          </span>
        </span>
      </button>

      {staff || ticking || offline ? (
        <div className="gm-hud__ticker">
          {staff ? <PoolSwitch /> : null}
          {boost ? (
            <span className="gm-pill gm-pill--boost" data-testid="hud-boost">
              <img className="gm-pill__obj" data-live="true" src="/brand/home/icon-bolt.webp" alt="" width={44} height={44} />
              <span>×{boost.multiplier}</span>
              <small data-testid="boost-timer">{now === null ? "" : formatCountdown(boostRemaining(boost.until, now))}</small>
              <span className="gm-sr"> left of your Lumens boost</span>
            </span>
          ) : null}
          {offline ? <SignalPill /> : risk.atRisk ? (
            // Only a check-in moves the streak, so its clock is the way there.
            <Link
              href="/checkin"
              className="gm-pillbtn"
              data-testid="streak-checkin"
              onClick={(e) => {
                if (leaveGuard.intercept("/checkin")) e.preventDefault();
                else cue("tap");
              }}
            >
              <span className="gm-sr">Check in. </span>
              <span className="gm-pill gm-pill--risk" data-testid="streak-risk">
                <img className="gm-pill__obj" src="/brand/home/streak-flame.webp" alt="" width={44} height={44} />
                <span data-testid="risk-timer">{now === null ? "" : formatCountdown(risk.msLeft)}</span>
                <small className="gm-pill__long">{(detail?.current ?? 0) > 0 ? "to save your streak" : "to start your streak"}</small>
                <small className="gm-pill__short">left<span className="gm-sr"> for your streak</span></small>
              </span>
            </Link>
          ) : null}
        </div>
      ) : null}

      <div className="gm-hud__right">
        <span className="gm-pill" data-testid="hud-lumens" data-state={lumens === null ? "unknown" : "known"}>
          <img className="gm-pill__obj" data-lumen-target src="/brand/home/lumen-coin.webp" alt="" width={44} height={44} />
          {lumens === null ? (
            <span aria-label={failed ? "Lumens unavailable" : "Loading your Lumens"}>–</span>
          ) : (
            <>
              <span aria-hidden="true">{fmt(lumens)}</span>
              <span className="gm-sr">{fmt(progress?.coins_earned ?? lumens)} Lumens</span>
            </>
          )}
        </span>
        <button
          type="button"
          className="gm-pillbtn"
          data-testid="hud-streak"
          aria-haspopup="dialog"
          aria-label={streak === null ? "Open your streak" : `${streak}-day streak. Open your streak`}
          onClick={() => open("streak")}
        >
          <span className="gm-pill" data-state={streak === null ? "unknown" : "known"}>
            <img
              className="gm-pill__obj"
              data-live={streak !== null && streak > 0 ? "true" : undefined}
              src="/brand/home/streak-flame.webp"
              alt=""
              width={44}
              height={44}
            />
            <span data-testid="hud-streak-n">{streak ?? "–"}</span>
          </span>
        </button>
      </div>

      <AccountSheet open={sheet === "account"} onClose={() => setSheet(null)} />
      <StreakSheet open={sheet === "streak"} onClose={() => setSheet(null)} detail={detail} loading={isPending} />
    </header>
  );
}
