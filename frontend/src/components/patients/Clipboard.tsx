"use client";
/* The clipboard: the station's checklist and what has been said, on one board (docs/design-
 * locks.md, "Patients, the voice consult").
 *
 * The checklist keeps the station's rule exactly: a done step and the current one are
 * readable, everything ahead is masked (stationMask), so the list is never a script to read
 * off. It is read-only: a step ticks from the consult or from a hands key, never from a tap.
 * Presentational: every row is handed in already decided. */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { StepDisplay } from "@/aurora/lib/stationMask.ts";
import type { SaidRow } from "./consult.ts";
import { Glyph } from "./glyphs.tsx";
import { GradeCard } from "./GradeCard.tsx";

export interface StepRow {
  n: number;
  /** Empty while the step is masked: the words never reach the page. */
  text: string;
  state: StepDisplay;
  critical: boolean;
  /** What Iris said of a technique described for this step, if she graded one. */
  note: string;
  /** How long the masked bar is, 0 to 1. Tracks nothing a student could read back. */
  mask: number;
}
export interface PhaseRows { name: string; steps: StepRow[] }
export type { SaidRow };

function Mark({ row }: { row: StepRow }) {
  if (row.state === "done") return <Glyph name="tick" />;
  if (row.state === "skipped") return <Glyph name="miss" />;
  if (row.state === "masked") return <Glyph name="lock" />;
  return <>{row.n}</>;
}

function Steps({ phases }: { phases: PhaseRows[] }) {
  const cur = useRef<HTMLLIElement>(null);
  const curN = phases.flatMap((p) => p.steps).find((s) => s.state === "current")?.n;
  // Keep the step you are on in view as the gate moves. The list is its own scroller.
  useEffect(() => {
    cur.current?.scrollIntoView({ block: "nearest" });
  }, [curN]);
  return (
    <ol className="pt-clip__list" data-testid="clip-steps">
      {phases.map((p) => (
        <li key={p.name}>
          <p className="pt-clip__phase">{p.name}</p>
          <ol className="pt-clip__list">
            {p.steps.map((s) => (
              <li
                key={s.n}
                ref={s.state === "current" ? cur : undefined}
                className="pt-step"
                data-state={s.state}
                data-step={s.n}
                aria-current={s.state === "current" ? "step" : undefined}
              >
                <span className="pt-step__mark" aria-hidden="true"><Mark row={s} /></span>
                {s.state === "masked" ? (
                  <span className="pt-step__text">
                    <i className="pt-step__mask" style={{ "--w": `${Math.round(36 + s.mask * 54)}%` } as CSSProperties} aria-hidden="true" />
                    <span className="gm-sr">A step ahead, hidden until you reach it</span>
                  </span>
                ) : (
                  <span className="pt-step__text">
                    <span className="gm-sr">
                      {s.state === "done" ? "Done: " : s.state === "skipped" ? "Not done: " : "Now: "}
                    </span>
                    {s.text}
                    {s.state === "skipped" || s.critical || s.note ? (
                      <small>
                        {[s.state === "skipped" ? "Not done" : "", s.critical ? "Critical step" : "", s.note].filter(Boolean).join(" · ")}
                      </small>
                    ) : null}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ol>
  );
}

function Said({ said }: { said: SaidRow[] }) {
  const end = useRef<HTMLLIElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [said.length]);
  if (said.length === 0) return <p className="pt-clip__empty">Nothing has been said yet.</p>;
  return (
    <ol className="pt-said" data-testid="clip-said">
      {said.map((m, i) => (
        <li key={m.id} data-who={m.who} ref={i === said.length - 1 ? end : undefined}>
          <b>{m.name}</b>
          {m.grade ? <GradeCard grade={m.grade} /> : m.text}
        </li>
      ))}
    </ol>
  );
}

export function Clipboard({
  procedure, phases, done, total, said,
}: { procedure: string; phases: PhaseRows[]; done: number; total: number; said: SaidRow[] }) {
  const [page, setPage] = useState<"steps" | "said">("steps");
  return (
    <div className="pt-clip" data-testid="clipboard">
      <div className="pt-clip__head">
        <h2 className="pt-clip__title">
          <span>{procedure}</span>
          <b data-testid="clip-count">{done} of {total}</b>
        </h2>
        <span className="gm-bar gm-bar--green gm-bar--light" aria-hidden="true">
          <span className="gm-bar__fill" style={{ "--gm-fill": total ? done / total : 0 } as CSSProperties} />
        </span>
      </div>
      <div className="gm-seg" role="group" aria-label="What the clipboard shows">
        <button type="button" aria-pressed={page === "steps"} onClick={() => setPage("steps")}>Steps</button>
        <button type="button" aria-pressed={page === "said"} onClick={() => setPage("said")}>Said so far</button>
      </div>
      {page === "steps" ? <Steps phases={phases} /> : <Said said={said} />}
    </div>
  );
}
