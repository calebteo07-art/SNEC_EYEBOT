/* This week's streak, on Home. The run itself is the HUD's number (the ONE streak numeral),
 * so this plate shows the seven days and what today needs. A failed progress read says so. */
import type { StreakDetail } from "@/hooks/useProgress";
import { apiErrorMessage } from "@/aurora/lib/apiError";
import { WeekRow } from "@/components/game/WeekRow.tsx";

export function WeekPlate({ detail, failed }: { detail: StreakDetail | undefined; failed: boolean }) {
  return (
    <section className="gm-panel gm-panel--dark hl-plate" data-testid="streak-tile" aria-labelledby="hl-week-h">
      <h2 className="hl-plate__h" id="hl-week-h">This week</h2>
      {detail ? (
        <>
          <WeekRow week={detail.week} doneToday={detail.done_today} />
          <p className="hl-plate__note">
            {detail.done_today ? "Today is done. Your flame is safe." : "Check in today to keep your flame lit."}
            {detail.freezes > 0 ? " One freeze ready." : ""}
          </p>
        </>
      ) : failed ? (
        <p className="hl-plate__note" role="alert">{apiErrorMessage("Couldn’t load your streak")}</p>
      ) : (
        <p className="hl-plate__note" aria-busy="true">Loading your week</p>
      )}
    </section>
  );
}
