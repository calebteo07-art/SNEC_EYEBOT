"use client";
/* The streak, opened from the HUD flame. The current run is the HUD's number (the ONE streak
 * numeral on a screen), so this sheet shows what the number is made of: the week, the best
 * run, the freeze, and how far the next tier is. The rules are tools/gamification/streak.py. */
import { Sheet } from "@/components/craft/Sheet.tsx";
import { DoorSlip } from "@/components/lost/DoorCard.tsx";
import { NOTES } from "@/components/lost/lostModel.ts";
import type { StreakDetail } from "@/hooks/useProgress";
import { WeekRow } from "./WeekRow.tsx";

export function StreakSheet({ open, onClose, detail, loading }: {
  open: boolean; onClose: () => void; detail: StreakDetail | undefined; loading: boolean;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Your streak" variant="sheet">
      {!open ? null : detail ? (
        <div className="gm-menu" data-testid="streak-sheet">
          <WeekRow week={detail.week} doneToday={detail.done_today} light />
          <div className="gm-menu__row">
            <span>Best run<small>Your longest streak so far</small></span>
            <b>{detail.best} {detail.best === 1 ? "day" : "days"}</b>
          </div>
          <div className="gm-menu__row">
            <span>Streak freeze<small>Covers one missed weekday. You earn one every 5 days.</small></span>
            <b>{detail.freezes > 0 ? "Ready" : "None"}</b>
          </div>
          <div className="gm-menu__row">
            {detail.next_tier ? (
              <>
                <span>Next: {detail.next_tier}<small>You are {detail.tier ? `at ${detail.tier}` : "just getting started"}</small></span>
                <b>{detail.to_next} {detail.to_next === 1 ? "day" : "days"} to go</b>
              </>
            ) : (
              <span>Top tier reached: {detail.tier}<small>Nothing left to unlock. Keep it burning.</small></span>
            )}
          </div>
          <p className="gm-menu__sub">
            Check in every weekday to keep your streak. Saturday and Sunday are rest days and never break it.
          </p>
        </div>
      ) : loading ? (
        <p className="gm-menu__sub" role="status">Loading your streak…</p>
      ) : (
        <DoorSlip note={NOTES.streakFailed} as="h3" reload="blue" data-testid="streak-failed" />
      )}
    </Sheet>
  );
}
