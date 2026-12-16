"use client";
/* The staff room's discipline switch (docs/design-locks.md, "The staff room").

   Only useCohortAnalytics and usePerformanceTrend take the parameter; the at-risk board
   follows it by matching each flagged student's role on the roster (boardView). Every other
   figure is cohort-wide, so it wears <AllDisciplines /> whenever a discipline is chosen:
   mark, never hide. The switch shows on Today, Students and Topics only (Shell.tsx). */
import { createContext, useContext, useState, type ReactNode } from "react";
import type { Discipline } from "@/hooks/useAdmin";

const Ctx = createContext<{ discipline: Discipline; setDiscipline: (d: Discipline) => void }>({
  discipline: "all",
  setDiscipline: () => {},
});

export const DISCIPLINES: { key: Discipline; label: string }[] = [
  { key: "all", label: "All" },
  { key: "oa_psa", label: "OA & PSA" },
  { key: "ot", label: "OT" },
];

export function DisciplineProvider({ children }: { children: ReactNode }) {
  const [discipline, setDiscipline] = useState<Discipline>("all");
  return <Ctx.Provider value={{ discipline, setDiscipline }}>{children}</Ctx.Provider>;
}

export function useDiscipline() {
  return useContext(Ctx);
}

/** The segmented switch. The top bar renders it; a page that follows it renders the `phone`
    copy under its h1, and CSS shows exactly one of the two at any width. */
export function DisciplineSwitch({ phone = false }: { phone?: boolean }) {
  const { discipline, setDiscipline } = useDiscipline();
  return (
    <div
      className={phone ? "sr-seg sr-phone-seg" : "sr-seg sr-bar-seg"}
      role="group"
      aria-label="Discipline"
      data-testid={phone ? "sr-discipline-phone" : "sr-discipline"}
    >
      {DISCIPLINES.map((d) => (
        <button
          key={d.key}
          type="button"
          data-discipline={d.key}
          aria-pressed={discipline === d.key}
          onClick={() => setDiscipline(d.key)}
        >
          {d.label}
        </button>
      ))}
    </div>
  );
}

/** On every figure the switch cannot re-scope, while a discipline is chosen. */
export function AllDisciplines() {
  const { discipline } = useDiscipline();
  if (discipline === "all") return null;
  return (
    <span className="sr-allmark" data-testid="sr-allmark" title="This figure covers every discipline; the switch does not change it.">
      All disciplines
    </span>
  );
}
