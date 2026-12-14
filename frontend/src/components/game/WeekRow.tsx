/* Seven days of a streak, one disc each. The state is never colour alone: done carries a
 * check, today the flame, a miss a dashed ring, and every disc has its meaning in words for a
 * screen reader ("Tuesday: missed"). */
import type { StreakDay } from "@/hooks/useProgress";
import { CheckGlyph } from "@/components/craft/glyphs.tsx";
import { cx } from "@/components/craft/cx.ts";

const SAY: Record<StreakDay["state"], string> = {
  done: "done",
  "rest-done": "rest day, done anyway",
  today: "today",
  missed: "missed",
  upcoming: "still to come",
  rest: "rest day",
};
const FULL: Record<string, string> = {
  Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday",
};

export function WeekRow({ week, light, doneToday }: { week: StreakDay[]; light?: boolean; doneToday?: boolean }) {
  return (
    <ol className={cx("gm-week", light && "gm-week--light")} data-testid="streak-week">
      {week.map((d) => {
        const lit = d.state === "today" && doneToday;
        const state = lit ? "done" : d.state;
        return (
          <li className="gm-day" data-state={state} key={d.date}>
            <span className="gm-day__disc" aria-hidden="true">
              {state === "done" || state === "rest-done" ? <CheckGlyph /> : null}
              {state === "today" ? <img src="/brand/home/streak-flame.webp" alt="" width={44} height={44} /> : null}
            </span>
            <span aria-hidden="true">{d.day.slice(0, 2)}</span>
            <span className="gm-sr">{FULL[d.day] ?? d.day}: {lit ? "done today" : SAY[d.state]}</span>
          </li>
        );
      })}
    </ol>
  );
}
